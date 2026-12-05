import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../server/roomManager.js';

test('RoomManager Ring mode flow (create, join, set secrets, crack & win)', () => {
  const rm = new RoomManager();
  const { room, player: p1 } = rm.createRoom('Alice', 'sock1');
  const joinRes = rm.joinRoom(room.code, 'Bob', 'sock2');
  assert.equal(joinRes.ok, true);
  if (!joinRes.ok) return;
  const p2 = joinRes.player;

  assert.equal(rm.startGame(room, p1.id).ok, true);
  assert.equal(room.phase, 'setup_secrets');

  assert.equal(rm.setSecret(room, p1.id, '1234').startedPlaying, false);
  assert.equal(rm.setSecret(room, p2.id, '5678').startedPlaying, true);
  assert.equal(room.phase, 'playing');
  assert.equal(room.currentTurnPlayerId, p1.id);

  // p1 guesses wrong -> advances to p2
  const g1 = rm.submitGuess(room, p1.id, '0123');
  assert.equal(g1.ok, true);
  assert.equal(room.currentTurnPlayerId, p2.id);

  // p2 cracks p1's secret '1234' -> p2 wins!
  const g2 = rm.submitGuess(room, p2.id, '1234');
  assert.equal(g2.ok, true);
  if (g2.ok) assert.equal(g2.gameEnded, true);
  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.winnerIds, [p2.id]);
});

test('RoomManager Shared Race masks other players guess digits during play', () => {
  const rm = new RoomManager();
  const { room, player: p1 } = rm.createRoom('Alice', 'sock1');
  const joinRes = rm.joinRoom(room.code, 'Bob', 'sock2');
  assert.equal(joinRes.ok, true);
  if (!joinRes.ok) return;
  const p2 = joinRes.player;

  rm.updateSettings(room, p1.id, { style: 'race', simultaneous: true });
  rm.startGame(room, p1.id);
  assert.equal(room.phase, 'playing');

  rm.submitGuess(room, p1.id, '0123');
  const viewAsP2 = rm.toPublicState(room, p2.id);
  assert.equal(viewAsP2.guesses[0].guess, '••••');
  const viewAsP1 = rm.toPublicState(room, p1.id);
  assert.equal(viewAsP1.guesses[0].guess, '0123');
});

test('RoomManager FFA Duel eliminates cracked opponents until last standing', () => {
  const rm = new RoomManager();
  const { room, player: p1 } = rm.createRoom('P1', 's1');
  const j2 = rm.joinRoom(room.code, 'P2', 's2');
  const j3 = rm.joinRoom(room.code, 'P3', 's3');
  assert.ok(j2.ok && j3.ok);
  if (!j2.ok || !j3.ok) return;

  rm.updateSettings(room, p1.id, { style: 'ffa' });
  rm.startGame(room, p1.id);
  rm.setSecret(room, p1.id, '1234');
  rm.setSecret(room, j2.player.id, '5678');
  rm.setSecret(room, j3.player.id, '9012');

  // P1 eliminates P2
  const hit1 = rm.submitGuess(room, p1.id, '5678', j2.player.id);
  assert.ok(hit1.ok && !hit1.gameEnded);
  assert.equal(j2.player.eliminated, true);
  // Turn skips eliminated P2 and goes to P3
  assert.equal(room.currentTurnPlayerId, j3.player.id);

  // P3 eliminates P1 -> P3 wins!
  const hit2 = rm.submitGuess(room, j3.player.id, '1234', p1.id);
  assert.ok(hit2.ok && hit2.gameEnded);
  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.winnerIds, [j3.player.id]);
});
