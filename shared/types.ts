export type PresetId = 'classic' | 'master10' | 'repeats' | 'speed5' | 'custom';

export type AiDifficulty = 'easy' | 'medium' | 'hard' | 'elite';

export type MultiplayerStyle = 'ring' | 'race' | 'ffa';

export interface GameConfig {
  presetId: PresetId;
  codeLength: number; // 2..10
  allowRepeats: boolean;
  allowLeadingZero: boolean;
  digitMax: number; // max digit inclusive, e.g. 9 means digits 0..9 (pool size = digitMax + 1)
  maxAttempts: number | null; // null = unlimited
}

export interface GuessResult {
  toros: number; // right digit, right position
  vaches: number; // right digit, wrong position
  isWin: boolean;
}

export interface GuessEntry {
  id: string;
  guess: string;
  toros: number;
  vaches: number;
  isWin: boolean;
  playerId: string;
  playerName: string;
  targetId: string;
  targetName: string;
  turnNumber: number;
  timestamp: number;
}

export interface ValidationResult {
  valid: boolean;
  reason?:
    | 'length'
    | 'non_digit'
    | 'out_of_range'
    | 'leading_zero'
    | 'duplicate_digits'
    | 'impossible_config';
}

export interface RoomPlayerPublic {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  botDifficulty?: AiDifficulty;
  hasSecret: boolean;
  eliminated: boolean;
  solvedTarget: boolean;
  connected: boolean;
  attemptsUsed: number;
  cracksCount: number;
  targetId: string | null; // Used in Ring mode (and Race = '__shared__')
}

export type RoomPhase = 'lobby' | 'setup_secrets' | 'playing' | 'finished';

export interface RoomStatePublic {
  code: string;
  phase: RoomPhase;
  style: MultiplayerStyle;
  simultaneous: boolean;
  config: GameConfig;
  players: RoomPlayerPublic[];
  currentTurnPlayerId: string | null;
  roundNumber: number;
  winnerIds: string[];
  winReason: string | null;
  guesses: GuessEntry[];
  revealedSecrets: Record<string, string>; // Only populated when phase === 'finished' or for eliminated players
  myPlayerId: string;
  mySecretSet: boolean;
  mySecretPreview: string | null;
}
