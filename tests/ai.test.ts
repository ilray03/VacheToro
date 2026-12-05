import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAiGuess, type AiHistoryEntry } from '../shared/ai.js';
import { evaluateGuess, generateRandomSecret, validateCode } from '../shared/engine.js';
import { PRESETS } from '../shared/presets.js';
import type { AiDifficulty, GameConfig } from '../shared/types.js';

function playAiGame(secret: string, config: GameConfig, difficulty: AiDifficulty, maxTurns = 25) {
  const history: AiHistoryEntry[] = [];
  for (let turn = 1; turn <= maxTurns; turn++) {
    const guess = computeAiGuess(history, config, difficulty);
    assert.equal(validateCode(guess, config).valid, true, `AI produced invalid guess ${guess}`);
    const res = evaluateGuess(secret, guess);
    if (res.isWin) return turn;
    history.push({ guess, toros: res.toros, vaches: res.vaches });
  }
  return -1;
}

test('Elite AI solves Classic 4-digit games reliably in <= 7 turns without cheating', () => {
  const classic = PRESETS.classic.config;
  const fixedSecrets = ['0123', '9876', '4271', '5092', '8314', '0941', '7265', '3801'];
  for (const secret of fixedSecrets) {
    const turns = playAiGame(secret, classic, 'elite', 8);
    assert.ok(turns > 0 && turns <= 7, `Elite took ${turns} turns for ${secret}`);
  }
});

test('Elite AI solves Repeats Chaos 4-digit games reliably', () => {
  const repeats = PRESETS.repeats.config;
  const secrets = ['1122', '0007', '9595', '4444'];
  for (const secret of secrets) {
    const turns = playAiGame(secret, repeats, 'elite', 10);
    assert.ok(turns > 0 && turns <= 9, `Elite took ${turns} turns for repeats ${secret}`);
  }
});

test('All AI difficulties produce valid moves on 10-digit Master mode quickly', () => {
  const master10 = PRESETS.master10.config;
  const secret = generateRandomSecret(master10);
  const start = Date.now();
  const turns = playAiGame(secret, master10, 'elite', 20);
  const elapsed = Date.now() - start;
  assert.ok(turns > 0 && turns <= 20, `Elite solved 10-digit in ${turns} turns`);
  assert.ok(elapsed < 4000, `10-digit Elite game took too long: ${elapsed}ms`);

  for (const diff of ['easy', 'medium', 'hard'] as AiDifficulty[]) {
    const g = computeAiGuess([{ guess: '0123456789', toros: 2, vaches: 8 }], master10, diff);
    assert.equal(validateCode(g, master10).valid, true);
  }
});
