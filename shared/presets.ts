import type { GameConfig, PresetId } from './types.js';

export interface PresetDefinition {
  id: Exclude<PresetId, 'custom'>;
  config: GameConfig;
  badge: string;
}

export const PRESETS: Record<Exclude<PresetId, 'custom'>, PresetDefinition> = {
  classic: {
    id: 'classic',
    badge: '4 • Unique',
    config: {
      presetId: 'classic',
      codeLength: 4,
      allowRepeats: false,
      allowLeadingZero: true,
      digitMax: 9,
      maxAttempts: null,
    },
  },
  repeats: {
    id: 'repeats',
    badge: '4 • Repeats',
    config: {
      presetId: 'repeats',
      codeLength: 4,
      allowRepeats: true,
      allowLeadingZero: true,
      digitMax: 9,
      maxAttempts: null,
    },
  },
  speed5: {
    id: 'speed5',
    badge: '5 • Unique',
    config: {
      presetId: 'speed5',
      codeLength: 5,
      allowRepeats: false,
      allowLeadingZero: true,
      digitMax: 9,
      maxAttempts: null,
    },
  },
  master10: {
    id: 'master10',
    badge: '10 • Master',
    config: {
      presetId: 'master10',
      codeLength: 10,
      allowRepeats: false,
      allowLeadingZero: true,
      digitMax: 9,
      maxAttempts: null,
    },
  },
};

export const DEFAULT_CONFIG: GameConfig = { ...PRESETS.classic.config };
