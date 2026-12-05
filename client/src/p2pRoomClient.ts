import Peer, { type DataConnection } from 'peerjs';
import { RoomManager, type Room } from '@shared/roomManager';
import type {
  AiDifficulty,
  GameConfig,
  MultiplayerStyle,
  RoomStatePublic,
} from '@shared/types';

type AckResult = { ok: boolean; error?: string; code?: string; playerId?: string; token?: string };

interface WireAction {
  type: 'action';
  reqId: string;
  event: string;
  payload?: unknown;
}

interface WireAck {
  type: 'ack';
  reqId: string;
  result: AckResult;
}

interface WireState {
  type: 'state';
  state: RoomStatePublic;
}

type WireMessage = WireAction | WireAck | WireState;

export interface RoomTransport {
  mode: 'socket' | 'p2p';
  createRoom(playerName: string): Promise<AckResult>;
  joinRoom(code: string, playerName: string, token?: string): Promise<AckResult>;
  leaveRoom(): void;
  updateSettings(payload: {
    config?: Partial<GameConfig>;
    style?: MultiplayerStyle;
    simultaneous?: boolean;
  }): Promise<AckResult>;
  addBot(difficulty: AiDifficulty): Promise<AckResult>;
  removePlayer(targetPlayerId: string): Promise<AckResult>;
  startGame(): Promise<AckResult>;
  setSecret(secret: string): Promise<AckResult>;
  submitGuess(guess: string, targetId?: string): Promise<AckResult>;
  rematch(): Promise<AckResult>;
  destroy(): void;
}

export class P2PRoomClient implements RoomTransport {
  public readonly mode = 'p2p' as const;
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();
  private pendingAcks = new Map<string, (res: AckResult) => void>();

  // Host-only authoritative state
  private rm: RoomManager | null = null;
  private hostRoomCode: string | null = null;
  private hostPlayerId: string | null = null;
  private botTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private onState: (state: RoomStatePublic) => void,
    private onConnectionChange: (connected: boolean) => void
  ) {
    // PeerJS connects lazily on create/join so entry screen shows ready immediately
    onConnectionChange(true);
  }

  private clearBotTimers() {
    for (const timer of this.botTimers.values()) {
      clearTimeout(timer);
    }
    this.botTimers.clear();
  }

  private broadcastHostState() {
    if (!this.rm || !this.hostRoomCode || !this.hostPlayerId) return;
    const room = this.rm.getRoom(this.hostRoomCode);
    if (!room) return;

    for (const player of room.players) {
      const publicState = this.rm.toPublicState(room, player.id);
      if (player.id === this.hostPlayerId) {
        this.onState(publicState);
      } else if (player.socketId) {
        const conn = this.guestConns.get(player.socketId);
        if (conn && conn.open) {
          conn.send({ type: 'state', state: publicState } satisfies WireState);
        }
      }
    }
  }

  private scheduleBotActions(room: Room) {
    this.clearBotTimers();
    if (room.phase !== 'playing' || !this.rm) return;

    if (!room.simultaneous) {
      const current = room.players.find((p) => p.id === room.currentTurnPlayerId);
      if (!current || !current.isBot || current.eliminated) return;

      const timer = setTimeout(() => {
        this.botTimers.delete(current.id);
        const latest = this.rm?.getRoom(room.code);
        if (!latest || latest.phase !== 'playing' || !this.rm) return;
        if (latest.currentTurnPlayerId !== current.id) return;

        const move = this.rm.computeBotMove(latest, current.id);
        if (!move) return;
        const res = this.rm.submitGuess(latest, current.id, move.guess, move.targetId);
        if (res.ok) {
          this.broadcastHostState();
          if (!res.gameEnded) {
            this.scheduleBotActions(latest);
          } else {
            this.clearBotTimers();
          }
        }
      }, 650);
      this.botTimers.set(current.id, timer);
    } else {
      const bots = room.players.filter(
        (p) =>
          p.isBot &&
          !p.eliminated &&
          (room.config.maxAttempts === null || p.attemptsUsed < room.config.maxAttempts)
      );
      for (const bot of bots) {
        const delay = 1800 + Math.floor(Math.random() * 1400);
        const timer = setTimeout(() => {
          this.botTimers.delete(bot.id);
          const latest = this.rm?.getRoom(room.code);
          if (!latest || latest.phase !== 'playing' || !this.rm) return;
          const move = this.rm.computeBotMove(latest, bot.id);
          if (!move) return;
          const res = this.rm.submitGuess(latest, bot.id, move.guess, move.targetId);
          if (res.ok) {
            this.broadcastHostState();
            if (!res.gameEnded) {
              this.scheduleBotActions(latest);
            } else {
              this.clearBotTimers();
            }
          }
        }, delay);
        this.botTimers.set(bot.id, timer);
      }
    }
  }

  private handleHostAction(
    peerId: string,
    event: string,
    payload: Record<string, unknown> = {}
  ): AckResult {
    if (!this.rm || !this.hostRoomCode) return { ok: false, error: 'room_not_found' };
    const room = this.rm.getRoom(this.hostRoomCode);
    if (!room) return { ok: false, error: 'room_not_found' };

    const mapping = this.rm.getSocketMapping(peerId);
    const actorId = mapping?.playerId;

    switch (event) {
      case 'room:join': {
        const res = this.rm.joinRoom(
          String(payload.code ?? ''),
          String(payload.playerName ?? 'Player'),
          peerId,
          payload.token ? String(payload.token) : undefined
        );
        if (!res.ok) return { ok: false, error: res.error };
        this.broadcastHostState();
        return {
          ok: true,
          code: res.room.code,
          playerId: res.player.id,
          token: res.player.token,
        };
      }
      case 'room:update_settings': {
        if (!actorId) return { ok: false, error: 'not_in_room' };
        const res = this.rm.updateSettings(room, actorId, payload as never);
        if (res.ok) this.broadcastHostState();
        return res;
      }
      case 'room:add_bot': {
        if (!actorId) return { ok: false, error: 'not_in_room' };
        const res = this.rm.addBot(room, actorId, (payload.difficulty as AiDifficulty) ?? 'medium');
        if (res.ok) this.broadcastHostState();
        return res;
      }
      case 'room:remove_player': {
        if (!actorId) return { ok: false, error: 'not_in_room' };
        const res = this.rm.removePlayer(room, actorId, String(payload.targetPlayerId ?? ''));
        if (res.ok) this.broadcastHostState();
        return res;
      }
      case 'room:start': {
        if (!actorId) return { ok: false, error: 'not_in_room' };
        const res = this.rm.startGame(room, actorId);
        if (res.ok) {
          this.broadcastHostState();
          if (room.phase === 'playing') this.scheduleBotActions(room);
        }
        return res;
      }
      case 'room:set_secret': {
        if (!actorId) return { ok: false, error: 'not_in_room' };
        const res = this.rm.setSecret(room, actorId, String(payload.secret ?? ''));
        if (res.ok) {
          this.broadcastHostState();
          if (res.startedPlaying) this.scheduleBotActions(room);
        }
        return res;
      }
      case 'room:guess': {
        if (!actorId) return { ok: false, error: 'not_in_room' };
        const res = this.rm.submitGuess(
          room,
          actorId,
          String(payload.guess ?? ''),
          payload.targetId ? String(payload.targetId) : undefined
        );
        if (res.ok) {
          this.broadcastHostState();
          if (res.gameEnded) this.clearBotTimers();
          else this.scheduleBotActions(room);
        }
        return res;
      }
      case 'room:rematch': {
        if (!actorId) return { ok: false, error: 'not_in_room' };
        this.clearBotTimers();
        const res = this.rm.returnToLobby(room, actorId);
        if (res.ok) this.broadcastHostState();
        return res;
      }
      case 'room:leave': {
        const updated = this.rm.leaveRoom(peerId);
        if (updated) this.broadcastHostState();
        return { ok: true };
      }
      default:
        return { ok: false, error: 'unknown_event' };
    }
  }

  async createRoom(playerName: string): Promise<AckResult> {
    this.destroy();
    const rm = new RoomManager();
    const { room, player } = rm.createRoom(playerName, 'HOST_LOCAL');
    this.rm = rm;
    this.hostRoomCode = room.code;
    this.hostPlayerId = player.id;

    return new Promise((resolve) => {
      const peer = new Peer(`vt-room-${room.code}`);
      this.peer = peer;

      const timeout = setTimeout(() => {
        resolve({ ok: false, error: 'connection_timeout' });
      }, 10000);

      peer.on('open', () => {
        clearTimeout(timeout);
        this.onConnectionChange(true);
        this.broadcastHostState();
        resolve({
          ok: true,
          code: room.code,
          playerId: player.id,
          token: player.token,
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        this.onConnectionChange(false);
        resolve({ ok: false, error: err.type || 'peer_error' });
      });

      peer.on('connection', (conn) => {
        this.guestConns.set(conn.peer, conn);
        conn.on('data', (raw) => {
          const msg = raw as WireMessage;
          if (msg?.type === 'action') {
            const result = this.handleHostAction(
              conn.peer,
              msg.event,
              (msg.payload as Record<string, unknown>) ?? {}
            );
            conn.send({ type: 'ack', reqId: msg.reqId, result } satisfies WireAck);
            // Send state right after ack in case join just succeeded
            if (msg.event === 'room:join' && result.ok) {
              this.broadcastHostState();
            }
          }
        });
        conn.on('close', () => {
          this.guestConns.delete(conn.peer);
          if (this.rm) {
            const info = this.rm.handleDisconnect(conn.peer);
            if (info) this.broadcastHostState();
          }
        });
      });
    });
  }

  async joinRoom(code: string, playerName: string, token?: string): Promise<AckResult> {
    this.destroy();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return { ok: false, error: 'room_not_found' };

    return new Promise((resolve) => {
      const peer = new Peer();
      this.peer = peer;

      const timeout = setTimeout(() => {
        resolve({ ok: false, error: 'room_not_found' });
      }, 10000);

      peer.on('error', () => {
        clearTimeout(timeout);
        resolve({ ok: false, error: 'room_not_found' });
      });

      peer.on('open', () => {
        const conn = peer.connect(`vt-room-${cleanCode}`, { reliable: true });
        this.hostConn = conn;

        conn.on('open', async () => {
          clearTimeout(timeout);
          this.onConnectionChange(true);
          const ack = await this.sendAction('room:join', {
            code: cleanCode,
            playerName,
            token,
          });
          resolve(ack);
        });

        conn.on('data', (raw) => {
          const msg = raw as WireMessage;
          if (msg?.type === 'ack') {
            const cb = this.pendingAcks.get(msg.reqId);
            if (cb) {
              this.pendingAcks.delete(msg.reqId);
              cb(msg.result);
            }
          } else if (msg?.type === 'state') {
            this.onState(msg.state);
          }
        });

        conn.on('close', () => {
          this.onConnectionChange(false);
        });
      });
    });
  }

  private sendAction(event: string, payload?: unknown): Promise<AckResult> {
    if (this.rm) {
      return Promise.resolve(
        this.handleHostAction('HOST_LOCAL', event, (payload as Record<string, unknown>) ?? {})
      );
    }
    if (!this.hostConn || !this.hostConn.open) {
      return Promise.resolve({ ok: false, error: 'disconnected' });
    }
    const reqId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
      this.pendingAcks.set(reqId, resolve);
      this.hostConn!.send({ type: 'action', reqId, event, payload } satisfies WireAction);
      setTimeout(() => {
        if (this.pendingAcks.has(reqId)) {
          this.pendingAcks.delete(reqId);
          resolve({ ok: false, error: 'timeout' });
        }
      }, 8000);
    });
  }

  leaveRoom() {
    if (this.rm) {
      this.destroy();
    } else {
      void this.sendAction('room:leave');
      this.destroy();
    }
  }

  updateSettings(payload: {
    config?: Partial<GameConfig>;
    style?: MultiplayerStyle;
    simultaneous?: boolean;
  }) {
    return this.sendAction('room:update_settings', payload);
  }

  addBot(difficulty: AiDifficulty) {
    return this.sendAction('room:add_bot', { difficulty });
  }

  removePlayer(targetPlayerId: string) {
    return this.sendAction('room:remove_player', { targetPlayerId });
  }

  startGame() {
    return this.sendAction('room:start');
  }

  setSecret(secret: string) {
    return this.sendAction('room:set_secret', { secret });
  }

  submitGuess(guess: string, targetId?: string) {
    return this.sendAction('room:guess', { guess, targetId });
  }

  rematch() {
    return this.sendAction('room:rematch');
  }

  destroy() {
    this.clearBotTimers();
    this.pendingAcks.clear();
    for (const c of this.guestConns.values()) {
      c.close();
    }
    this.guestConns.clear();
    this.hostConn?.close();
    this.hostConn = null;
    this.peer?.destroy();
    this.peer = null;
    this.rm = null;
    this.hostRoomCode = null;
    this.hostPlayerId = null;
  }
}
