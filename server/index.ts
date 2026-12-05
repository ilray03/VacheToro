import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import type { AiDifficulty, GameConfig, MultiplayerStyle } from '../shared/types.js';
import { RoomManager, type Room } from './roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT ?? 3000);

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: { origin: '*' },
});

const roomManager = new RoomManager();
const botTimers = new Map<string, NodeJS.Timeout>();

function clearBotTimers(roomCode: string) {
  for (const [key, timer] of botTimers.entries()) {
    if (key.startsWith(`${roomCode}:`)) {
      clearTimeout(timer);
      botTimers.delete(key);
    }
  }
}

function broadcastRoom(room: Room) {
  for (const player of room.players) {
    if (player.socketId) {
      io.to(player.socketId).emit('room:state', roomManager.toPublicState(room, player.id));
    }
  }
}

function scheduleBotActions(room: Room) {
  clearBotTimers(room.code);
  if (room.phase !== 'playing') return;

  if (!room.simultaneous) {
    const current = room.players.find((p) => p.id === room.currentTurnPlayerId);
    if (!current || !current.isBot || current.eliminated) return;

    const key = `${room.code}:${current.id}`;
    const timer = setTimeout(() => {
      botTimers.delete(key);
      const latestRoom = roomManager.getRoom(room.code);
      if (!latestRoom || latestRoom.phase !== 'playing') return;
      if (latestRoom.currentTurnPlayerId !== current.id) return;

      const move = roomManager.computeBotMove(latestRoom, current.id);
      if (!move) return;
      const res = roomManager.submitGuess(latestRoom, current.id, move.guess, move.targetId);
      if (res.ok) {
        broadcastRoom(latestRoom);
        if (!res.gameEnded) {
          scheduleBotActions(latestRoom);
        } else {
          clearBotTimers(latestRoom.code);
        }
      }
    }, 650);
    botTimers.set(key, timer);
  } else {
    // Simultaneous mode: bots pace a guess every ~2.2-3.2s
    const bots = room.players.filter(
      (p) =>
        p.isBot &&
        !p.eliminated &&
        (room.config.maxAttempts === null || p.attemptsUsed < room.config.maxAttempts)
    );
    for (const bot of bots) {
      const key = `${room.code}:${bot.id}`;
      const delay = 1800 + Math.floor(Math.random() * 1400);
      const timer = setTimeout(() => {
        botTimers.delete(key);
        const latestRoom = roomManager.getRoom(room.code);
        if (!latestRoom || latestRoom.phase !== 'playing') return;
        const move = roomManager.computeBotMove(latestRoom, bot.id);
        if (!move) return;
        const res = roomManager.submitGuess(latestRoom, bot.id, move.guess, move.targetId);
        if (res.ok) {
          broadcastRoom(latestRoom);
          if (!res.gameEnded) {
            scheduleBotActions(latestRoom);
          } else {
            clearBotTimers(latestRoom.code);
          }
        }
      }, delay);
      botTimers.set(key, timer);
    }
  }
}

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    (
      payload: { playerName: string },
      cb?: (res: { ok: true; code: string; playerId: string; token: string } | { ok: false; error: string }) => void
    ) => {
      const { room, player } = roomManager.createRoom(payload?.playerName ?? 'Player 1', socket.id);
      socket.join(room.code);
      cb?.({ ok: true, code: room.code, playerId: player.id, token: player.token });
      broadcastRoom(room);
    }
  );

  socket.on(
    'room:join',
    (
      payload: { code: string; playerName: string; token?: string },
      cb?: (res: { ok: true; code: string; playerId: string; token: string } | { ok: false; error: string }) => void
    ) => {
      const res = roomManager.joinRoom(
        payload?.code ?? '',
        payload?.playerName ?? 'Player',
        socket.id,
        payload?.token
      );
      if (!res.ok) {
        cb?.({ ok: false, error: res.error });
        return;
      }
      socket.join(res.room.code);
      cb?.({
        ok: true,
        code: res.room.code,
        playerId: res.player.id,
        token: res.player.token,
      });
      broadcastRoom(res.room);
    }
  );

  socket.on('room:leave', () => {
    const room = roomManager.leaveRoom(socket.id);
    if (room) {
      socket.leave(room.code);
      broadcastRoom(room);
    }
  });

  socket.on(
    'room:update_settings',
    (
      payload: {
        config?: Partial<GameConfig>;
        style?: MultiplayerStyle;
        simultaneous?: boolean;
      },
      cb?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const mapping = roomManager.getSocketMapping(socket.id);
      if (!mapping) return cb?.({ ok: false, error: 'not_in_room' });
      const room = roomManager.getRoom(mapping.roomCode);
      if (!room) return cb?.({ ok: false, error: 'room_not_found' });

      const res = roomManager.updateSettings(room, mapping.playerId, payload);
      cb?.(res);
      if (res.ok) broadcastRoom(room);
    }
  );

  socket.on(
    'room:add_bot',
    (
      payload: { difficulty: AiDifficulty },
      cb?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const mapping = roomManager.getSocketMapping(socket.id);
      if (!mapping) return cb?.({ ok: false, error: 'not_in_room' });
      const room = roomManager.getRoom(mapping.roomCode);
      if (!room) return cb?.({ ok: false, error: 'room_not_found' });

      const res = roomManager.addBot(room, mapping.playerId, payload.difficulty ?? 'medium');
      cb?.(res);
      if (res.ok) broadcastRoom(room);
    }
  );

  socket.on(
    'room:remove_player',
    (
      payload: { targetPlayerId: string },
      cb?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const mapping = roomManager.getSocketMapping(socket.id);
      if (!mapping) return cb?.({ ok: false, error: 'not_in_room' });
      const room = roomManager.getRoom(mapping.roomCode);
      if (!room) return cb?.({ ok: false, error: 'room_not_found' });

      const res = roomManager.removePlayer(room, mapping.playerId, payload.targetPlayerId);
      cb?.(res);
      if (res.ok) broadcastRoom(room);
    }
  );

  socket.on('room:start', (cb?: (res: { ok: boolean; error?: string }) => void) => {
    const mapping = roomManager.getSocketMapping(socket.id);
    if (!mapping) return cb?.({ ok: false, error: 'not_in_room' });
    const room = roomManager.getRoom(mapping.roomCode);
    if (!room) return cb?.({ ok: false, error: 'room_not_found' });

    const res = roomManager.startGame(room, mapping.playerId);
    cb?.(res);
    if (res.ok) {
      broadcastRoom(room);
      if (room.phase === 'playing') {
        scheduleBotActions(room);
      }
    }
  });

  socket.on(
    'room:set_secret',
    (
      payload: { secret: string },
      cb?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const mapping = roomManager.getSocketMapping(socket.id);
      if (!mapping) return cb?.({ ok: false, error: 'not_in_room' });
      const room = roomManager.getRoom(mapping.roomCode);
      if (!room) return cb?.({ ok: false, error: 'room_not_found' });

      const res = roomManager.setSecret(room, mapping.playerId, payload.secret);
      cb?.(res);
      if (res.ok) {
        broadcastRoom(room);
        if (res.startedPlaying) {
          scheduleBotActions(room);
        }
      }
    }
  );

  socket.on(
    'room:guess',
    (
      payload: { guess: string; targetId?: string },
      cb?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const mapping = roomManager.getSocketMapping(socket.id);
      if (!mapping) return cb?.({ ok: false, error: 'not_in_room' });
      const room = roomManager.getRoom(mapping.roomCode);
      if (!room) return cb?.({ ok: false, error: 'room_not_found' });

      const res = roomManager.submitGuess(
        room,
        mapping.playerId,
        payload.guess,
        payload.targetId
      );
      cb?.(res);
      if (res.ok) {
        broadcastRoom(room);
        if (res.gameEnded) {
          clearBotTimers(room.code);
        } else {
          scheduleBotActions(room);
        }
      }
    }
  );

  socket.on('room:rematch', (cb?: (res: { ok: boolean; error?: string }) => void) => {
    const mapping = roomManager.getSocketMapping(socket.id);
    if (!mapping) return cb?.({ ok: false, error: 'not_in_room' });
    const room = roomManager.getRoom(mapping.roomCode);
    if (!room) return cb?.({ ok: false, error: 'room_not_found' });

    clearBotTimers(room.code);
    const res = roomManager.returnToLobby(room, mapping.playerId);
    cb?.(res);
    if (res.ok) broadcastRoom(room);
  });

  socket.on('disconnect', () => {
    const info = roomManager.handleDisconnect(socket.id);
    if (info) {
      broadcastRoom(info.room);
    }
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'VacheToro' });
});

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distClient = path.resolve(__dirname, '../../dist-client');
    app.use(express.static(distClient));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distClient, 'index.html'));
    });
  }

  setInterval(() => roomManager.cleanupStaleRooms(), 1000 * 60 * 15);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VacheToro server running at http://localhost:${PORT}`);
    const nets = os.networkInterfaces();
    for (const iface of Object.values(nets)) {
      for (const addr of iface ?? []) {
        if (addr.family === 'IPv4' && !addr.internal) {
          console.log(`LAN (Phone/Tablet): http://${addr.address}:${PORT}`);
        }
      }
    }
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
