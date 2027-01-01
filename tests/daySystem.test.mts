import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDaySystem,
  livesForDay,
  resolveCaughtOutcome,
  TEMP_PROGRESS_KEY,
  type TempStorageLike,
} from '../src/core/daySystem.ts';

function makeMemoryStorage(): TempStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: key => { map.delete(key); },
  };
}

test('3 lives progress cleanly from Day 1 to Day 3 when caught between 12 and 4 a.m.', () => {
  assert.equal(livesForDay(1), 3);
  assert.equal(livesForDay(2), 2);
  assert.equal(livesForDay(3), 1);

  assert.deepEqual(resolveCaughtOutcome(1, 0), { action: 'nextDay', nextDay: 2, livesRemaining: 2 });
  assert.deepEqual(resolveCaughtOutcome(1, 2.5), { action: 'nextDay', nextDay: 2, livesRemaining: 2 });
  assert.deepEqual(resolveCaughtOutcome(2, 3.99), { action: 'nextDay', nextDay: 3, livesRemaining: 1 });
  assert.deepEqual(resolveCaughtOutcome(3, 1.2), { action: 'gameOver', reason: 'noLives' });
});

test('caught at or after 4:00 a.m. ends immediately with no Day 2 or Day 3', () => {
  assert.deepEqual(resolveCaughtOutcome(1, 4.0), { action: 'gameOver', reason: 'after4am' });
  assert.deepEqual(resolveCaughtOutcome(1, 4.5), { action: 'gameOver', reason: 'after4am' });
  assert.deepEqual(resolveCaughtOutcome(2, 4.0), { action: 'gameOver', reason: 'after4am' });
  assert.deepEqual(resolveCaughtOutcome(1, 2.0, true), { action: 'gameOver', reason: 'after4am' });
});

test('temporary progress persists across Day 1 -> Day 2 -> Day 3 and clears after Day 3 ends', () => {
  const store = makeMemoryStorage();
  const sys = createDaySystem(store);
  sys.startFreshRun();
  assert.equal(sys.getDay(), 1);
  assert.equal(sys.getLives(), 3);

  sys.recordReward('hammer');
  sys.recordReward('power');
  sys.recordInventory(['torch', 'hammer'], 'hammer');
  sys.recordClue('c1', 'Three symbols scratched in.');
  sys.recordPages([0, 2]);

  // Caught at 2:30 a.m. on Day 1 -> Day 2, temp progress kept
  const d1 = sys.handleCaught(2.5);
  assert.deepEqual(d1, { action: 'nextDay', nextDay: 2, livesRemaining: 2 });
  let saved = sys.loadTemp();
  assert.ok(saved);
  assert.equal(saved.day, 2);
  assert.equal(saved.lives, 2);
  assert.deepEqual(saved.solvedRewards, ['hammer', 'power']);
  assert.deepEqual(saved.inventoryItems, ['torch', 'hammer']);
  assert.equal(saved.selectedItem, 'hammer');
  assert.deepEqual(saved.pages, [0, 2]);

  // Add progress on Day 2 and get caught at 3:45 a.m. -> Day 3, temp progress kept
  sys.recordReward('masterKey');
  const d2 = sys.handleCaught(3.75);
  assert.deepEqual(d2, { action: 'nextDay', nextDay: 3, livesRemaining: 1 });
  saved = sys.loadTemp();
  assert.ok(saved);
  assert.equal(saved.day, 3);
  assert.equal(saved.lives, 1);
  assert.deepEqual(saved.solvedRewards, ['hammer', 'power', 'masterKey']);

  // Caught on Day 3 -> game over, temp storage wiped
  const d3 = sys.handleCaught(1.0);
  assert.deepEqual(d3, { action: 'gameOver', reason: 'noLives' });
  assert.equal(store.map.has(TEMP_PROGRESS_KEY), false);
  assert.equal(sys.loadTemp(), null);
});

test('catching player at 4:00 a.m. on Day 1 clears temporary progress immediately', () => {
  const store = makeMemoryStorage();
  const sys = createDaySystem(store);
  sys.startFreshRun();
  sys.recordReward('hammer');
  const outcome = sys.handleCaught(4.0);
  assert.deepEqual(outcome, { action: 'gameOver', reason: 'after4am' });
  assert.equal(store.map.has(TEMP_PROGRESS_KEY), false);
});
