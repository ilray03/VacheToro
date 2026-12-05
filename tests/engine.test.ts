import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateSearchSpace,
  evaluateGuess,
  generateRandomSecret,
  sanitizeConfig,
  validateCode,
} from '../shared/engine.js';
import { PRESETS } from '../shared/presets.js';

test('evaluateGuess handles classic unique digits', () => {
  assert.deepEqual(evaluateGuess('4271', '4271'), { toros: 4, vaches: 0, isWin: true });
  assert.deepEqual(evaluateGuess('4271', '4790'), { toros: 1, vaches: 1, isWin: false });
  assert.deepEqual(evaluateGuess('4271', '1724'), { toros: 0, vaches: 4, isWin: false });
  assert.deepEqual(evaluateGuess('4271', '5689'), { toros: 0, vaches: 0, isWin: false });
});

test('evaluateGuess handles repeated digits accurately', () => {
  // Secret 1123 vs Guess 1211 -> pos0 exact (1T); remaining secret {1,2,3}, guess {2,1,1} -> 1V for '2', 1V for '1' = 2V
  assert.deepEqual(evaluateGuess('1123', '1211'), { toros: 1, vaches: 2, isWin: false });
  // Secret 1234 vs Guess 1111 -> pos0 exact (1T), no extra 1s in remaining secret -> 0V
  assert.deepEqual(evaluateGuess('1234', '1111'), { toros: 1, vaches: 0, isWin: false });
  // Secret 0099 vs Guess 9900 -> 0T, 4V
  assert.deepEqual(evaluateGuess('0099', '9900'), { toros: 0, vaches: 4, isWin: false });
});

test('validateCode enforces classic, leading-zero, repeats, and 10-digit rules', () => {
  const classic = PRESETS.classic.config;
  assert.equal(validateCode('0123', classic).valid, true);
  assert.equal(validateCode('1123', classic).valid, false);
  assert.equal(validateCode('123', classic).valid, false);

  const noLeadZero = sanitizeConfig({ ...classic, allowLeadingZero: false });
  assert.equal(validateCode('0123', noLeadZero).valid, false);
  assert.equal(validateCode('1023', noLeadZero).valid, true);

  const master10 = PRESETS.master10.config;
  assert.equal(validateCode('9876543210', master10).valid, true);
  assert.equal(validateCode('9876543211', master10).valid, false);
  assert.equal(estimateSearchSpace(classic), 5040);
});

test('generateRandomSecret always produces valid codes across presets', () => {
  for (const preset of Object.values(PRESETS)) {
    for (let i = 0; i < 25; i++) {
      const s = generateRandomSecret(preset.config);
      assert.equal(validateCode(s, preset.config).valid, true);
    }
  }
});
