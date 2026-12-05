import type { GameConfig, GuessResult, ValidationResult } from './types.js';

export function sanitizeConfig(raw: Partial<GameConfig>): GameConfig {
  const digitMax = Math.min(9, Math.max(3, Math.floor(raw.digitMax ?? 9)));
  const poolSize = digitMax + 1;
  let allowRepeats = Boolean(raw.allowRepeats ?? false);
  let codeLength = Math.min(10, Math.max(2, Math.floor(raw.codeLength ?? 4)));
  const allowLeadingZero = Boolean(raw.allowLeadingZero ?? true);

  // If no repeats and codeLength exceeds available unique digits, clamp or enable repeats
  const maxUniqueLen = allowLeadingZero ? poolSize : poolSize;
  if (!allowRepeats && codeLength > maxUniqueLen) {
    codeLength = maxUniqueLen;
  }

  let maxAttempts: number | null = null;
  if (raw.maxAttempts !== null && raw.maxAttempts !== undefined) {
    const parsed = Math.floor(raw.maxAttempts);
    if (Number.isFinite(parsed) && parsed >= 3 && parsed <= 50) {
      maxAttempts = parsed;
    }
  }

  return {
    presetId: raw.presetId ?? 'custom',
    codeLength,
    allowRepeats,
    allowLeadingZero,
    digitMax,
    maxAttempts,
  };
}

export function isConfigPossible(config: GameConfig): boolean {
  const poolSize = config.digitMax + 1;
  if (config.codeLength < 2 || config.codeLength > 10) return false;
  if (config.digitMax < 1 || config.digitMax > 9) return false;
  if (!config.allowRepeats && config.codeLength > poolSize) return false;
  if (!config.allowLeadingZero && config.digitMax === 0) return false;
  return true;
}

export function validateCode(code: string, config: GameConfig): ValidationResult {
  if (!isConfigPossible(config)) {
    return { valid: false, reason: 'impossible_config' };
  }
  if (code.length !== config.codeLength) {
    return { valid: false, reason: 'length' };
  }
  for (let i = 0; i < code.length; i++) {
    const ch = code.charCodeAt(i) - 48;
    if (ch < 0 || ch > 9) {
      return { valid: false, reason: 'non_digit' };
    }
    if (ch > config.digitMax) {
      return { valid: false, reason: 'out_of_range' };
    }
  }
  if (!config.allowLeadingZero && code[0] === '0') {
    return { valid: false, reason: 'leading_zero' };
  }
  if (!config.allowRepeats) {
    const seen = new Set<string>();
    for (let i = 0; i < code.length; i++) {
      if (seen.has(code[i])) {
        return { valid: false, reason: 'duplicate_digits' };
      }
      seen.add(code[i]);
    }
  }
  return { valid: true };
}

/**
 * Standard Bulls & Cows (VacheToro) evaluation.
 * Works identically for unique-digit codes and repeated-digit codes of any length:
 * 1) Count exact position matches -> Toros.
 * 2) For unmatched positions, count min(freq in secret, freq in guess) per digit -> Vaches.
 */
export function evaluateGuess(secret: string, guess: string): GuessResult {
  const len = secret.length;
  let toros = 0;
  const secretCounts = new Int32Array(10);
  const guessCounts = new Int32Array(10);

  for (let i = 0; i < len; i++) {
    const s = secret.charCodeAt(i) - 48;
    const g = guess.charCodeAt(i) - 48;
    if (s === g) {
      toros++;
    } else {
      secretCounts[s]++;
      guessCounts[g]++;
    }
  }

  let vaches = 0;
  for (let d = 0; d < 10; d++) {
    const sc = secretCounts[d];
    const gc = guessCounts[d];
    vaches += sc < gc ? sc : gc;
  }

  return {
    toros,
    vaches,
    isWin: toros === len,
  };
}

export function generateRandomSecret(config: GameConfig): string {
  const pool: number[] = [];
  for (let d = 0; d <= config.digitMax; d++) {
    pool.push(d);
  }

  const digits: number[] = [];
  if (config.allowRepeats) {
    for (let i = 0; i < config.codeLength; i++) {
      const minD = i === 0 && !config.allowLeadingZero ? 1 : 0;
      const d = minD + Math.floor(Math.random() * (config.digitMax - minD + 1));
      digits.push(d);
    }
  } else {
    const available = [...pool];
    for (let i = 0; i < config.codeLength; i++) {
      let candidates = available;
      if (i === 0 && !config.allowLeadingZero) {
        candidates = available.filter((d) => d !== 0);
      }
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      digits.push(chosen);
      const idx = available.indexOf(chosen);
      available.splice(idx, 1);
    }
  }
  return digits.join('');
}

export function estimateSearchSpace(config: GameConfig): number {
  const pool = config.digitMax + 1;
  const firstChoices = config.allowLeadingZero ? pool : pool - 1;
  if (config.allowRepeats) {
    return firstChoices * Math.pow(pool, config.codeLength - 1);
  }
  let total = firstChoices;
  for (let i = 1; i < config.codeLength; i++) {
    total *= pool - i;
  }
  return total;
}
