import {
  estimateSearchSpace,
  evaluateGuess,
  generateRandomSecret,
  validateCode,
} from './engine.js';
import type { AiDifficulty, GameConfig } from './types.js';

export interface AiHistoryEntry {
  guess: string;
  toros: number;
  vaches: number;
}

const SMALL_SPACE_LIMIT = 35000;

interface PackedCode {
  str: string;
  digits: Uint8Array;
}

function packCode(str: string): PackedCode {
  const digits = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    digits[i] = str.charCodeAt(i) - 48;
  }
  return { str, digits };
}

function scorePacked(secret: Uint8Array, guess: Uint8Array, len: number): number {
  let toros = 0;
  // Fixed small stack-like arrays for digits 0..9
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, s5 = 0, s6 = 0, s7 = 0, s8 = 0, s9 = 0;
  let g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0, g8 = 0, g9 = 0;

  for (let i = 0; i < len; i++) {
    const s = secret[i];
    const g = guess[i];
    if (s === g) {
      toros++;
    } else {
      switch (s) {
        case 0: s0++; break; case 1: s1++; break; case 2: s2++; break; case 3: s3++; break; case 4: s4++; break;
        case 5: s5++; break; case 6: s6++; break; case 7: s7++; break; case 8: s8++; break; case 9: s9++; break;
      }
      switch (g) {
        case 0: g0++; break; case 1: g1++; break; case 2: g2++; break; case 3: g3++; break; case 4: g4++; break;
        case 5: g5++; break; case 6: g6++; break; case 7: g7++; break; case 8: g8++; break; case 9: g9++; break;
      }
    }
  }

  const vaches =
    (s0 < g0 ? s0 : g0) +
    (s1 < g1 ? s1 : g1) +
    (s2 < g2 ? s2 : g2) +
    (s3 < g3 ? s3 : g3) +
    (s4 < g4 ? s4 : g4) +
    (s5 < g5 ? s5 : g5) +
    (s6 < g6 ? s6 : g6) +
    (s7 < g7 ? s7 : g7) +
    (s8 < g8 ? s8 : g8) +
    (s9 < g9 ? s9 : g9);

  return (toros << 4) | vaches;
}

function enumerateAllCodes(config: GameConfig): PackedCode[] {
  const results: PackedCode[] = [];
  const len = config.codeLength;
  const maxD = config.digitMax;
  const current = new Uint8Array(len);
  const used = new Uint8Array(10);

  function backtrack(pos: number) {
    if (pos === len) {
      let str = '';
      for (let i = 0; i < len; i++) str += String.fromCharCode(48 + current[i]);
      results.push({ str, digits: current.slice() });
      return;
    }
    const startD = pos === 0 && !config.allowLeadingZero ? 1 : 0;
    for (let d = startD; d <= maxD; d++) {
      if (!config.allowRepeats && used[d]) continue;
      current[pos] = d;
      used[d] = 1;
      backtrack(pos + 1);
      used[d] = 0;
    }
  }

  backtrack(0);
  return results;
}

function isConsistent(candidate: string, history: AiHistoryEntry[]): boolean {
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    const res = evaluateGuess(candidate, h.guess);
    if (res.toros !== h.toros || res.vaches !== h.vaches) {
      return false;
    }
  }
  return true;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function sampleArray<T>(arr: T[], maxCount: number): T[] {
  if (arr.length <= maxCount) return arr;
  const copy = arr.slice();
  const out: T[] = [];
  for (let i = 0; i < maxCount; i++) {
    const idx = i + Math.floor(Math.random() * (copy.length - i));
    const tmp = copy[i];
    copy[i] = copy[idx];
    copy[idx] = tmp;
    out.push(copy[i]);
  }
  return out;
}

function selectBestProbeMinimax(
  probes: PackedCode[],
  candidates: PackedCode[],
  candidateSet: Set<string>,
  len: number,
  preferMinMaxBucket: boolean
): string {
  const evalTargets = candidates.length > 450 ? sampleArray(candidates, 450) : candidates;
  const targetCount = evalTargets.length;
  // Max possible packed score is (len << 4) | len -> <= 170
  const buckets = new Int32Array(256);
  const usedBuckets: number[] = [];

  let bestProbe = candidates[0].str;
  let bestMaxBucket = Infinity;
  let bestSumSq = Infinity;
  let bestIsCandidate = false;

  for (let p = 0; p < probes.length; p++) {
    const probe = probes[p];
    usedBuckets.length = 0;

    for (let c = 0; c < targetCount; c++) {
      const code = scorePacked(evalTargets[c].digits, probe.digits, len);
      if (buckets[code] === 0) {
        usedBuckets.push(code);
      }
      buckets[code]++;
    }

    let maxBucket = 0;
    let sumSq = 0;
    for (let b = 0; b < usedBuckets.length; b++) {
      const k = usedBuckets[b];
      const cnt = buckets[k];
      if (cnt > maxBucket) maxBucket = cnt;
      sumSq += cnt * cnt;
      buckets[k] = 0;
    }

    const isCand = candidateSet.has(probe.str);

    let better = false;
    if (preferMinMaxBucket) {
      if (maxBucket < bestMaxBucket) better = true;
      else if (maxBucket === bestMaxBucket) {
        if (sumSq < bestSumSq) better = true;
        else if (sumSq === bestSumSq && isCand && !bestIsCandidate) better = true;
      }
    } else {
      if (sumSq < bestSumSq) better = true;
      else if (sumSq === bestSumSq && isCand && !bestIsCandidate) better = true;
    }

    if (better) {
      bestMaxBucket = maxBucket;
      bestSumSq = sumSq;
      bestIsCandidate = isCand;
      bestProbe = probe.str;
    }
  }

  return bestProbe;
}

function solveSmallSpace(
  history: AiHistoryEntry[],
  config: GameConfig,
  difficulty: AiDifficulty
): string {
  const pastGuesses = new Set(history.map((h) => h.guess));

  if (history.length === 0) {
    if (difficulty === 'elite' && config.allowRepeats && config.codeLength >= 4) {
      // Classic Mastermind balanced opening: e.g. AABB or ABCD depending on pool
      // For pool=10, 4 distinct digits maximizes initial partition diversity
      const uniqueConfig: GameConfig = { ...config, allowRepeats: false };
      if (config.codeLength <= config.digitMax + 1) {
        return generateRandomSecret(uniqueConfig);
      }
    }
    return generateRandomSecret(config);
  }

  const allCodes = enumerateAllCodes(config);

  if (difficulty === 'easy') {
    // Easy AI: 30% obeys just the most recent clue; 70% picks a fresh random valid code
    const fresh = allCodes.filter((c) => !pastGuesses.has(c.str));
    if (fresh.length === 0) return generateRandomSecret(config);
    if (Math.random() < 0.35) {
      const last = history[history.length - 1];
      const lastPacked = packCode(last.guess);
      const targetScore = (last.toros << 4) | last.vaches;
      const partial = fresh.filter(
        (c) => scorePacked(c.digits, lastPacked.digits, config.codeLength) === targetScore
      );
      if (partial.length > 0) return pickRandom(partial).str;
    }
    return pickRandom(fresh).str;
  }

  // Filter exact consistent candidates
  const packedHistory = history.map((h) => ({
    digits: packCode(h.guess).digits,
    score: (h.toros << 4) | h.vaches,
  }));

  const candidates: PackedCode[] = [];
  for (let i = 0; i < allCodes.length; i++) {
    const c = allCodes[i];
    let ok = true;
    for (let h = 0; h < packedHistory.length; h++) {
      if (
        scorePacked(c.digits, packedHistory[h].digits, config.codeLength) !==
        packedHistory[h].score
      ) {
        ok = false;
        break;
      }
    }
    if (ok) candidates.push(c);
  }

  if (candidates.length === 0) {
    // Fallback safeguard (should never happen unless history is contradictory)
    const fresh = allCodes.filter((c) => !pastGuesses.has(c.str));
    return fresh.length > 0 ? pickRandom(fresh).str : generateRandomSecret(config);
  }

  if (candidates.length <= 2) {
    return candidates[0].str;
  }

  if (difficulty === 'medium') {
    return pickRandom(candidates).str;
  }

  const candidateSet = new Set(candidates.map((c) => c.str));

  if (difficulty === 'hard') {
    const probes = sampleArray(candidates, 120);
    return selectBestProbeMinimax(probes, candidates, candidateSet, config.codeLength, false);
  }

  // Elite AI: Full Minimax + Expected-Size tiebreaker + Knuth non-candidate probing
  let probes: PackedCode[];
  if (candidates.length <= 220) {
    const nonCands = allCodes.filter((c) => !candidateSet.has(c.str) && !pastGuesses.has(c.str));
    const sampledNonCands = sampleArray(nonCands, 220);
    probes = candidates.concat(sampledNonCands);
  } else {
    probes = sampleArray(candidates, 280);
  }

  return selectBestProbeMinimax(probes, candidates, candidateSet, config.codeLength, true);
}

// ============================================================================
// Large-Space Engine (5+ digits with repeats, or 6..10 digits)
// Pure mathematical deduction + CSP + Simulated Annealing (NO CHEATING)
// ============================================================================

interface DerivedConstraints {
  neverAppears: boolean[]; // length 10
  notAtPos: boolean[][]; // [pos][digit]
  exactDigitPool: Set<number> | null; // if !allowRepeats and toros+vaches === codeLength
}

function deriveConstraints(history: AiHistoryEntry[], config: GameConfig): DerivedConstraints {
  const len = config.codeLength;
  const neverAppears = new Array(10).fill(false);
  const notAtPos: boolean[][] = Array.from({ length: len }, () => new Array(10).fill(false));
  let exactDigitPool: Set<number> | null = null;

  for (const h of history) {
    const totalMatches = h.toros + h.vaches;
    if (totalMatches === 0) {
      for (let i = 0; i < len; i++) {
        neverAppears[h.guess.charCodeAt(i) - 48] = true;
      }
    }
    if (h.toros === 0) {
      for (let i = 0; i < len; i++) {
        notAtPos[i][h.guess.charCodeAt(i) - 48] = true;
      }
    }
    if (!config.allowRepeats && totalMatches === len && !exactDigitPool) {
      exactDigitPool = new Set<number>();
      for (let i = 0; i < len; i++) {
        exactDigitPool.add(h.guess.charCodeAt(i) - 48);
      }
    }
  }

  return { neverAppears, notAtPos, exactDigitPool };
}

function fitnessDistance(code: string, history: AiHistoryEntry[]): number {
  let err = 0;
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    const res = evaluateGuess(code, h.guess);
    err += Math.abs(res.toros - h.toros) * 2 + Math.abs(res.vaches - h.vaches);
  }
  return err;
}

function buildRandomValidFromConstraints(
  config: GameConfig,
  constraints: DerivedConstraints
): string | null {
  const len = config.codeLength;
  const digits: number[] = new Array(len);
  const used = new Array(10).fill(false);

  function build(pos: number): boolean {
    if (pos === len) return true;
    const choices: number[] = [];
    const minD = pos === 0 && !config.allowLeadingZero ? 1 : 0;
    for (let d = minD; d <= config.digitMax; d++) {
      if (constraints.neverAppears[d]) continue;
      if (constraints.notAtPos[pos][d]) continue;
      if (constraints.exactDigitPool && !constraints.exactDigitPool.has(d)) continue;
      if (!config.allowRepeats && used[d]) continue;
      choices.push(d);
    }
    if (choices.length === 0) return false;
    shuffleInPlace(choices);
    for (const d of choices) {
      digits[pos] = d;
      used[d] = true;
      if (build(pos + 1)) return true;
      used[d] = false;
    }
    return false;
  }

  if (!build(0)) return null;
  return digits.join('');
}

/**
 * Finds strictly consistent candidates in huge search spaces (up to 10 digits)
 * using constraint-guided initialization + randomized local search / simulated annealing.
 */
function findConsistentCandidatesLarge(
  history: AiHistoryEntry[],
  config: GameConfig,
  constraints: DerivedConstraints,
  desiredCount: number,
  budgetMs: number
): string[] {
  const start = Date.now();
  const found = new Set<string>();
  const pastGuesses = new Set(history.map((h) => h.guess));
  const len = config.codeLength;

  // Allowed digit pool for mutations
  const allowedDigits: number[] = [];
  for (let d = 0; d <= config.digitMax; d++) {
    if (!constraints.neverAppears[d] && (!constraints.exactDigitPool || constraints.exactDigitPool.has(d))) {
      allowedDigits.push(d);
    }
  }
  if (allowedDigits.length === 0) return [];

  let restarts = 0;
  while (found.size < desiredCount && Date.now() - start < budgetMs && restarts < 400) {
    restarts++;
    let current =
      buildRandomValidFromConstraints(config, constraints) ?? generateRandomSecret(config);
    let currentErr = fitnessDistance(current, history);
    if (currentErr === 0) {
      if (!pastGuesses.has(current)) found.add(current);
      continue;
    }

    let temp = 1.6;
    const maxSteps = 280;
    for (let step = 0; step < maxSteps; step++) {
      if (Date.now() - start >= budgetMs) break;

      const arr = current.split('');
      let nextStr: string;

      if (!config.allowRepeats && (constraints.exactDigitPool || Math.random() < 0.65)) {
        // Swap two positions or replace one position with an unused allowed digit
        if (Math.random() < 0.6 || allowedDigits.length === len) {
          const i = Math.floor(Math.random() * len);
          const j = Math.floor(Math.random() * len);
          if (i === j) continue;
          const tmp = arr[i];
          arr[i] = arr[j];
          arr[j] = tmp;
        } else {
          const usedSet = new Set(arr.map((ch) => Number(ch)));
          const unused = allowedDigits.filter((d) => !usedSet.has(d));
          if (unused.length === 0) continue;
          const i = Math.floor(Math.random() * len);
          const d = pickRandom(unused);
          arr[i] = String(d);
        }
        nextStr = arr.join('');
      } else {
        // Mutate 1 or 2 positions
        const i = Math.floor(Math.random() * len);
        const d = pickRandom(allowedDigits);
        arr[i] = String(d);
        if (!config.allowRepeats && new Set(arr).size !== len) {
          // Swap with existing occurrence if duplicate created
          const existingIdx = current.indexOf(String(d));
          if (existingIdx >= 0 && existingIdx !== i) {
            arr[existingIdx] = current[i];
          }
        }
        nextStr = arr.join('');
      }

      if (!validateCode(nextStr, config).valid) continue;

      const nextErr = fitnessDistance(nextStr, history);
      if (nextErr === 0) {
        if (!pastGuesses.has(nextStr)) found.add(nextStr);
        break;
      }

      const delta = nextErr - currentErr;
      if (delta <= 0 || Math.random() < Math.exp(-delta / temp)) {
        current = nextStr;
        currentErr = nextErr;
      }
      temp *= 0.985;
    }
  }

  return Array.from(found);
}

function solveLargeSpace(
  history: AiHistoryEntry[],
  config: GameConfig,
  difficulty: AiDifficulty
): string {
  const pastGuesses = new Set(history.map((h) => h.guess));

  if (history.length === 0) {
    if (!config.allowRepeats) return generateRandomSecret(config);
    // For repeat mode opening, prefer diverse digits when possible
    if (config.codeLength <= config.digitMax + 1) {
      return generateRandomSecret({ ...config, allowRepeats: false });
    }
    return generateRandomSecret(config);
  }

  if (difficulty === 'easy') {
    for (let i = 0; i < 20; i++) {
      const g = generateRandomSecret(config);
      if (!pastGuesses.has(g)) return g;
    }
    return generateRandomSecret(config);
  }

  const constraints = deriveConstraints(history, config);

  // Elite early-game information probing for huge non-repeat spaces when pool >= 2*len (e.g., 5 digits out of 10)
  if (
    difficulty === 'elite' &&
    history.length === 1 &&
    !config.allowRepeats &&
    config.digitMax + 1 >= config.codeLength * 2
  ) {
    const usedInFirst = new Set(history[0].guess.split('').map(Number));
    const remaining: number[] = [];
    for (let d = 0; d <= config.digitMax; d++) {
      if (!usedInFirst.has(d)) remaining.push(d);
    }
    if (remaining.length >= config.codeLength) {
      shuffleInPlace(remaining);
      if (!config.allowLeadingZero && remaining[0] === 0) {
        const nz = remaining.findIndex((d) => d !== 0);
        if (nz > 0) {
          const t = remaining[0];
          remaining[0] = remaining[nz];
          remaining[nz] = t;
        }
      }
      const probe = remaining.slice(0, config.codeLength).join('');
      if (validateCode(probe, config).valid && !pastGuesses.has(probe)) {
        return probe;
      }
    }
  }

  const targetCount = difficulty === 'medium' ? 5 : difficulty === 'hard' ? 40 : 140;
  const budgetMs = difficulty === 'medium' ? 25 : difficulty === 'hard' ? 55 : 110;

  const consistent = findConsistentCandidatesLarge(
    history,
    config,
    constraints,
    targetCount,
    budgetMs
  );

  if (consistent.length === 0) {
    // Fallback: best constraint-satisfying code we can generate
    for (let i = 0; i < 30; i++) {
      const c = buildRandomValidFromConstraints(config, constraints);
      if (c && !pastGuesses.has(c)) return c;
    }
    return generateRandomSecret(config);
  }

  if (consistent.length === 1 || difficulty === 'medium') {
    return consistent[0];
  }

  const packed = consistent.map(packCode);
  const candSet = new Set(consistent);
  return selectBestProbeMinimax(
    packed,
    packed,
    candSet,
    config.codeLength,
    difficulty === 'elite'
  );
}

export function computeAiGuess(
  history: AiHistoryEntry[],
  config: GameConfig,
  difficulty: AiDifficulty
): string {
  const space = estimateSearchSpace(config);
  const guess =
    space <= SMALL_SPACE_LIMIT
      ? solveSmallSpace(history, config, difficulty)
      : solveLargeSpace(history, config, difficulty);

  // Final safety check to guarantee valid format
  if (!validateCode(guess, config).valid) {
    return generateRandomSecret(config);
  }
  return guess;
}

// Exported helper for tests to verify candidate consistency
export { isConsistent };
