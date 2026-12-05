import { computeAiGuess, type AiHistoryEntry } from '../shared/ai.js';
import {
  evaluateGuess,
  generateRandomSecret,
  isConfigPossible,
  sanitizeConfig,
  validateCode,
} from '../shared/engine.js';
import { DEFAULT_CONFIG } from '../shared/presets.js';
import type {
  AiDifficulty,
  GameConfig,
  GuessEntry,
  MultiplayerStyle,
  RoomPhase,
  RoomPlayerPublic,
  RoomStatePublic,
} from '../shared/types.js';

export interface InternalPlayer {
  id: string;
  token: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  botDifficulty?: AiDifficulty;
  secret: string | null;
  eliminated: boolean;
  solvedTarget: boolean;
  connected: boolean;
  socketId: string | null;
  attemptsUsed: number;
  cracksCount: number;
  targetId: string | null;
}

export interface Room {
  code: string;
  phase: RoomPhase;
  style: MultiplayerStyle;
  simultaneous: boolean;
  config: GameConfig;
  players: InternalPlayer[];
  sharedSecret: string | null;
  currentTurnPlayerId: string | null;
  roundNumber: number;
  winnerIds: string[];
  winReason: string | null;
  guesses: GuessEntry[];
  createdAt: number;
  updatedAt: number;
}

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function generateRoomCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private socketToPlayer = new Map<string, { roomCode: string; playerId: string }>();

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase().trim());
  }

  getSocketMapping(socketId: string) {
    return this.socketToPlayer.get(socketId);
  }

  createRoom(
    hostName: string,
    socketId: string
  ): { room: Room; player: InternalPlayer } {
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const player: InternalPlayer = {
      id: randomId('p'),
      token: randomId('tok'),
      name: hostName.trim().slice(0, 20) || 'Player 1',
      isHost: true,
      isBot: false,
      secret: null,
      eliminated: false,
      solvedTarget: false,
      connected: true,
      socketId,
      attemptsUsed: 0,
      cracksCount: 0,
      targetId: null,
    };

    const room: Room = {
      code,
      phase: 'lobby',
      style: 'ring',
      simultaneous: false,
      config: { ...DEFAULT_CONFIG },
      players: [player],
      sharedSecret: null,
      currentTurnPlayerId: null,
      roundNumber: 1,
      winnerIds: [],
      winReason: null,
      guesses: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.socketToPlayer.set(socketId, { roomCode: code, playerId: player.id });
    return { room, player };
  }

  joinRoom(
    rawCode: string,
    playerName: string,
    socketId: string,
    reconnectToken?: string
  ): { ok: true; room: Room; player: InternalPlayer } | { ok: false; error: string } {
    const code = rawCode.toUpperCase().trim();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'room_not_found' };
    }

    if (reconnectToken) {
      const existing = room.players.find((p) => p.token === reconnectToken && !p.isBot);
      if (existing) {
        if (existing.socketId) {
          this.socketToPlayer.delete(existing.socketId);
        }
        existing.connected = true;
        existing.socketId = socketId;
        this.socketToPlayer.set(socketId, { roomCode: code, playerId: existing.id });
        room.updatedAt = Date.now();
        return { ok: true, room, player: existing };
      }
    }

    if (room.phase !== 'lobby') {
      return { ok: false, error: 'game_already_started' };
    }
    if (room.players.length >= 8) {
      return { ok: false, error: 'room_full' };
    }

    const cleanName = playerName.trim().slice(0, 20) || `Player ${room.players.length + 1}`;
    const player: InternalPlayer = {
      id: randomId('p'),
      token: randomId('tok'),
      name: cleanName,
      isHost: false,
      isBot: false,
      secret: null,
      eliminated: false,
      solvedTarget: false,
      connected: true,
      socketId,
      attemptsUsed: 0,
      cracksCount: 0,
      targetId: null,
    };

    room.players.push(player);
    room.updatedAt = Date.now();
    this.socketToPlayer.set(socketId, { roomCode: code, playerId: player.id });
    return { ok: true, room, player };
  }

  handleDisconnect(socketId: string): { room: Room; player: InternalPlayer } | null {
    const mapping = this.socketToPlayer.get(socketId);
    if (!mapping) return null;
    this.socketToPlayer.delete(socketId);

    const room = this.rooms.get(mapping.roomCode);
    if (!room) return null;

    const player = room.players.find((p) => p.id === mapping.playerId);
    if (!player) return null;

    player.connected = false;
    player.socketId = null;
    room.updatedAt = Date.now();

    // Transfer host if needed in lobby
    if (player.isHost) {
      const nextHuman = room.players.find((p) => !p.isBot && p.connected);
      if (nextHuman) {
        player.isHost = false;
        nextHuman.isHost = true;
      }
    }

    return { room, player };
  }

  leaveRoom(socketId: string): Room | null {
    const mapping = this.socketToPlayer.get(socketId);
    if (!mapping) return null;
    this.socketToPlayer.delete(socketId);

    const room = this.rooms.get(mapping.roomCode);
    if (!room) return null;

    const idx = room.players.findIndex((p) => p.id === mapping.playerId);
    if (idx === -1) return null;

    const wasHost = room.players[idx].isHost;
    room.players.splice(idx, 1);

    const humansLeft = room.players.filter((p) => !p.isBot);
    if (humansLeft.length === 0) {
      this.rooms.delete(room.code);
      return null;
    }

    if (wasHost) {
      humansLeft[0].isHost = true;
    }
    room.updatedAt = Date.now();
    return room;
  }

  updateSettings(
    room: Room,
    actorId: string,
    payload: {
      config?: Partial<GameConfig>;
      style?: MultiplayerStyle;
      simultaneous?: boolean;
    }
  ): { ok: true } | { ok: false; error: string } {
    const actor = room.players.find((p) => p.id === actorId);
    if (!actor || !actor.isHost) return { ok: false, error: 'not_host' };
    if (room.phase !== 'lobby') return { ok: false, error: 'not_in_lobby' };

    if (payload.config) {
      const next = sanitizeConfig({ ...room.config, ...payload.config });
      if (!isConfigPossible(next)) return { ok: false, error: 'invalid_config' };
      room.config = next;
    }
    if (payload.style) {
      room.style = payload.style;
    }
    if (typeof payload.simultaneous === 'boolean') {
      room.simultaneous = payload.simultaneous;
    }
    room.updatedAt = Date.now();
    return { ok: true };
  }

  addBot(
    room: Room,
    actorId: string,
    difficulty: AiDifficulty
  ): { ok: true } | { ok: false; error: string } {
    const actor = room.players.find((p) => p.id === actorId);
    if (!actor || !actor.isHost) return { ok: false, error: 'not_host' };
    if (room.phase !== 'lobby') return { ok: false, error: 'not_in_lobby' };
    if (room.players.length >= 8) return { ok: false, error: 'room_full' };

    const botIndex = room.players.filter((p) => p.isBot).length + 1;
    const labelMap: Record<AiDifficulty, string> = {
      easy: 'Bot Calf',
      medium: 'Bot Heifer',
      hard: 'Bot Bull',
      elite: 'Bot Toro Elite',
    };

    room.players.push({
      id: randomId('bot'),
      token: randomId('btok'),
      name: `${labelMap[difficulty]} #${botIndex}`,
      isHost: false,
      isBot: true,
      botDifficulty: difficulty,
      secret: null,
      eliminated: false,
      solvedTarget: false,
      connected: true,
      socketId: null,
      attemptsUsed: 0,
      cracksCount: 0,
      targetId: null,
    });
    room.updatedAt = Date.now();
    return { ok: true };
  }

  removePlayer(
    room: Room,
    actorId: string,
    targetPlayerId: string
  ): { ok: true } | { ok: false; error: string } {
    const actor = room.players.find((p) => p.id === actorId);
    if (!actor || !actor.isHost) return { ok: false, error: 'not_host' };
    if (room.phase !== 'lobby') return { ok: false, error: 'not_in_lobby' };
    if (actorId === targetPlayerId) return { ok: false, error: 'cannot_remove_self' };

    const idx = room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) return { ok: false, error: 'player_not_found' };

    const removed = room.players[idx];
    if (removed.socketId) {
      this.socketToPlayer.delete(removed.socketId);
    }
    room.players.splice(idx, 1);
    room.updatedAt = Date.now();
    return { ok: true };
  }

  startGame(room: Room, actorId: string): { ok: true } | { ok: false; error: string } {
    const actor = room.players.find((p) => p.id === actorId);
    if (!actor || !actor.isHost) return { ok: false, error: 'not_host' };
    if (room.phase !== 'lobby') return { ok: false, error: 'not_in_lobby' };

    // Need at least 2 players for ring/ffa, or >= 1 for race
    if (room.style !== 'race' && room.players.length < 2) {
      return { ok: false, error: 'need_more_players' };
    }

    // Reset round state
    room.guesses = [];
    room.winnerIds = [];
    room.winReason = null;
    room.roundNumber = 1;
    room.sharedSecret = null;

    for (const p of room.players) {
      p.secret = null;
      p.eliminated = false;
      p.solvedTarget = false;
      p.attemptsUsed = 0;
      p.cracksCount = 0;
      p.targetId = null;
    }

    if (room.style === 'race') {
      room.sharedSecret = generateRandomSecret(room.config);
      for (const p of room.players) {
        p.targetId = '__shared__';
      }
      room.phase = 'playing';
      room.currentTurnPlayerId = room.players[0]?.id ?? null;
    } else {
      // Assign bots' secrets immediately
      for (const p of room.players) {
        if (p.isBot) {
          p.secret = generateRandomSecret(room.config);
        }
      }
      const allHumansReady = room.players.every((p) => p.secret !== null);
      if (allHumansReady) {
        this.beginPlayingPhase(room);
      } else {
        room.phase = 'setup_secrets';
      }
    }

    room.updatedAt = Date.now();
    return { ok: true };
  }

  setSecret(
    room: Room,
    playerId: string,
    secret: string
  ): { ok: true; startedPlaying: boolean } | { ok: false; error: string } {
    if (room.phase !== 'setup_secrets') {
      return { ok: false, error: 'wrong_phase' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'player_not_found' };

    const check = validateCode(secret, room.config);
    if (!check.valid) return { ok: false, error: check.reason ?? 'invalid_secret' };

    player.secret = secret;
    room.updatedAt = Date.now();

    if (room.players.every((p) => p.secret !== null)) {
      this.beginPlayingPhase(room);
      return { ok: true, startedPlaying: true };
    }
    return { ok: true, startedPlaying: false };
  }

  private beginPlayingPhase(room: Room) {
    if (room.style === 'ring') {
      // Shuffle player order for ring targeting, keep turn order clean
      const ids = room.players.map((p) => p.id);
      for (let i = 0; i < ids.length; i++) {
        const p = room.players.find((x) => x.id === ids[i])!;
        p.targetId = ids[(i + 1) % ids.length];
      }
    }
    room.phase = 'playing';
    room.currentTurnPlayerId = room.players[0]?.id ?? null;
  }

  submitGuess(
    room: Room,
    playerId: string,
    guess: string,
    requestedTargetId?: string
  ): { ok: true; entry: GuessEntry; gameEnded: boolean } | { ok: false; error: string } {
    if (room.phase !== 'playing') {
      return { ok: false, error: 'not_playing' };
    }
    const player = room.players.find((p) => p.id === playerId);
    if (!player || player.eliminated) {
      return { ok: false, error: 'player_inactive' };
    }

    if (!room.simultaneous && room.currentTurnPlayerId !== playerId) {
      return { ok: false, error: 'not_your_turn' };
    }

    if (
      room.config.maxAttempts !== null &&
      player.attemptsUsed >= room.config.maxAttempts
    ) {
      return { ok: false, error: 'no_attempts_left' };
    }

    const check = validateCode(guess, room.config);
    if (!check.valid) {
      return { ok: false, error: check.reason ?? 'invalid_guess' };
    }

    let targetSecret: string | null = null;
    let targetId = '';
    let targetName = '';

    if (room.style === 'race') {
      targetId = '__shared__';
      targetName = 'Shared Secret';
      targetSecret = room.sharedSecret;
    } else if (room.style === 'ring') {
      const target = room.players.find((p) => p.id === player.targetId);
      if (!target || !target.secret) return { ok: false, error: 'invalid_target' };
      targetId = target.id;
      targetName = target.name;
      targetSecret = target.secret;
    } else {
      // FFA: player picks an active opponent
      const chosenId = requestedTargetId ?? player.targetId;
      const target = room.players.find(
        (p) => p.id === chosenId && p.id !== player.id && !p.eliminated
      );
      if (!target || !target.secret) {
        return { ok: false, error: 'invalid_target' };
      }
      targetId = target.id;
      targetName = target.name;
      targetSecret = target.secret;
    }

    if (!targetSecret) return { ok: false, error: 'missing_secret' };

    const result = evaluateGuess(targetSecret, guess);
    player.attemptsUsed++;

    const entry: GuessEntry = {
      id: randomId('g'),
      guess,
      toros: result.toros,
      vaches: result.vaches,
      isWin: result.isWin,
      playerId: player.id,
      playerName: player.name,
      targetId,
      targetName,
      turnNumber: player.attemptsUsed,
      timestamp: Date.now(),
    };
    room.guesses.push(entry);

    let gameEnded = false;

    if (result.isWin) {
      if (room.style === 'ring' || room.style === 'race') {
        player.solvedTarget = true;
        room.phase = 'finished';
        room.winnerIds = [player.id];
        room.winReason =
          room.style === 'race' ? 'cracked_shared' : 'cracked_target';
        gameEnded = true;
      } else {
        // FFA: eliminate target!
        const target = room.players.find((p) => p.id === targetId);
        if (target) {
          target.eliminated = true;
          player.cracksCount++;
        }
        const survivors = room.players.filter((p) => !p.eliminated);
        if (survivors.length <= 1) {
          room.phase = 'finished';
          room.winnerIds = survivors.map((s) => s.id);
          room.winReason = 'last_standing';
          gameEnded = true;
        }
      }
    }

    if (!gameEnded) {
      // Check maxAttempts exhaustion
      if (room.config.maxAttempts !== null) {
        const anyoneCanPlay = room.players.some(
          (p) => !p.eliminated && p.attemptsUsed < room.config.maxAttempts!
        );
        if (!anyoneCanPlay) {
          room.phase = 'finished';
          room.winnerIds = [];
          room.winReason = 'max_attempts_reached';
          gameEnded = true;
        }
      }
    }

    if (!gameEnded && !room.simultaneous) {
      this.advanceTurn(room, player.id);
    }

    room.updatedAt = Date.now();
    return { ok: true, entry, gameEnded };
  }

  private advanceTurn(room: Room, justPlayedId: string) {
    const active = room.players.filter(
      (p) =>
        !p.eliminated &&
        (room.config.maxAttempts === null || p.attemptsUsed < room.config.maxAttempts)
    );
    if (active.length === 0) return;

    const fullIdx = room.players.findIndex((p) => p.id === justPlayedId);
    for (let offset = 1; offset <= room.players.length; offset++) {
      const candidate = room.players[(fullIdx + offset) % room.players.length];
      if (
        !candidate.eliminated &&
        (room.config.maxAttempts === null ||
          candidate.attemptsUsed < room.config.maxAttempts)
      ) {
        if ((fullIdx + offset) >= room.players.length) {
          room.roundNumber++;
        }
        room.currentTurnPlayerId = candidate.id;
        return;
      }
    }
  }

  computeBotMove(
    room: Room,
    botId: string
  ): { guess: string; targetId?: string } | null {
    const bot = room.players.find((p) => p.id === botId && p.isBot && !p.eliminated);
    if (!bot) return null;

    let targetId: string | undefined;
    if (room.style === 'race') {
      targetId = '__shared__';
    } else if (room.style === 'ring') {
      targetId = bot.targetId ?? undefined;
    } else {
      const opponents = room.players.filter((p) => p.id !== bot.id && !p.eliminated);
      if (opponents.length === 0) return null;
      // Pick opponent the bot already has clues against, or first active opponent
      const withClues = opponents.find((op) =>
        room.guesses.some((g) => g.playerId === bot.id && g.targetId === op.id)
      );
      targetId = (withClues ?? opponents[0]).id;
    }

    const history: AiHistoryEntry[] = room.guesses
      .filter((g) => g.playerId === bot.id && g.targetId === targetId)
      .map((g) => ({
        guess: g.guess,
        toros: g.toros,
        vaches: g.vaches,
      }));

    const guess = computeAiGuess(history, room.config, bot.botDifficulty ?? 'medium');
    return { guess, targetId };
  }

  returnToLobby(room: Room, actorId: string): { ok: true } | { ok: false; error: string } {
    const actor = room.players.find((p) => p.id === actorId);
    if (!actor || !actor.isHost) return { ok: false, error: 'not_host' };

    room.phase = 'lobby';
    room.guesses = [];
    room.winnerIds = [];
    room.winReason = null;
    room.sharedSecret = null;
    room.currentTurnPlayerId = null;
    room.roundNumber = 1;
    for (const p of room.players) {
      p.secret = null;
      p.eliminated = false;
      p.solvedTarget = false;
      p.attemptsUsed = 0;
      p.cracksCount = 0;
      p.targetId = null;
    }
    room.updatedAt = Date.now();
    return { ok: true };
  }

  toPublicState(room: Room, viewerId: string): RoomStatePublic {
    const viewer = room.players.find((p) => p.id === viewerId);
    const revealedSecrets: Record<string, string> = {};

    for (const p of room.players) {
      if ((room.phase === 'finished' || p.eliminated) && p.secret) {
        revealedSecrets[p.id] = p.secret;
      }
    }
    if (room.phase === 'finished' && room.sharedSecret) {
      revealedSecrets['__shared__'] = room.sharedSecret;
    }

    const players: RoomPlayerPublic[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      isHost: p.isHost,
      isBot: p.isBot,
      botDifficulty: p.botDifficulty,
      hasSecret: p.secret !== null,
      eliminated: p.eliminated,
      solvedTarget: p.solvedTarget,
      connected: p.connected,
      attemptsUsed: p.attemptsUsed,
      cracksCount: p.cracksCount,
      targetId: p.targetId,
    }));

    const publicGuesses: GuessEntry[] = room.guesses.map((g) => {
      if (
        room.style === 'race' &&
        room.phase === 'playing' &&
        g.playerId !== viewerId
      ) {
        return { ...g, guess: '•'.repeat(g.guess.length) };
      }
      return g;
    });

    return {
      code: room.code,
      phase: room.phase,
      style: room.style,
      simultaneous: room.simultaneous,
      config: room.config,
      players,
      currentTurnPlayerId: room.currentTurnPlayerId,
      roundNumber: room.roundNumber,
      winnerIds: room.winnerIds,
      winReason: room.winReason,
      guesses: publicGuesses,
      revealedSecrets,
      myPlayerId: viewerId,
      mySecretSet: viewer?.secret !== null,
      mySecretPreview: viewer?.secret ?? null,
    };
  }

  cleanupStaleRooms(maxAgeMs = 1000 * 60 * 60 * 6) {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = room.players.some((p) => !p.isBot && p.connected);
      if (!anyConnected && now - room.updatedAt > maxAgeMs) {
        this.rooms.delete(code);
      }
    }
  }
}
