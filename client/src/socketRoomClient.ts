import { io, type Socket } from 'socket.io-client';
import type {
  AiDifficulty,
  GameConfig,
  MultiplayerStyle,
  RoomStatePublic,
} from '@shared/types';
import type { RoomTransport } from './p2pRoomClient';

type AckResult = { ok: boolean; error?: string; code?: string; playerId?: string; token?: string };

export class SocketRoomClient implements RoomTransport {
  public readonly mode = 'socket' as const;
  private socket: Socket;

  constructor(
    serverUrl: string | undefined,
    onState: (state: RoomStatePublic) => void,
    onConnectionChange: (connected: boolean) => void,
    onAutoConnect?: () => void
  ) {
    this.socket = io(serverUrl || undefined, { transports: ['websocket', 'polling'] });
    this.socket.on('connect', () => {
      onConnectionChange(true);
      onAutoConnect?.();
    });
    this.socket.on('disconnect', () => onConnectionChange(false));
    this.socket.on('room:state', onState);
  }

  private emitAck(event: string, payload?: unknown): Promise<AckResult> {
    return new Promise((resolve) => {
      if (payload !== undefined) {
        this.socket.emit(event, payload, (res: AckResult) => resolve(res ?? { ok: false }));
      } else {
        this.socket.emit(event, (res: AckResult) => resolve(res ?? { ok: false }));
      }
    });
  }

  createRoom(playerName: string) {
    return this.emitAck('room:create', { playerName });
  }

  joinRoom(code: string, playerName: string, token?: string) {
    return this.emitAck('room:join', { code, playerName, token });
  }

  leaveRoom() {
    this.socket.emit('room:leave');
  }

  updateSettings(payload: {
    config?: Partial<GameConfig>;
    style?: MultiplayerStyle;
    simultaneous?: boolean;
  }) {
    return this.emitAck('room:update_settings', payload);
  }

  addBot(difficulty: AiDifficulty) {
    return this.emitAck('room:add_bot', { difficulty });
  }

  removePlayer(targetPlayerId: string) {
    return this.emitAck('room:remove_player', { targetPlayerId });
  }

  startGame() {
    return this.emitAck('room:start');
  }

  setSecret(secret: string) {
    return this.emitAck('room:set_secret', { secret });
  }

  submitGuess(guess: string, targetId?: string) {
    return this.emitAck('room:guess', { guess, targetId });
  }

  rematch() {
    return this.emitAck('room:rematch');
  }

  destroy() {
    this.socket.disconnect();
  }
}
