import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/shared/config.ts';

test('all five houses are distinct and remain inside the walkable park bounds', () => {
  assert.equal(CONFIG.houses.length, 5);
  const positions = new Set<string>();
  for (const house of CONFIG.houses) {
    assert.ok(Math.abs(house.x) + house.w / 2 < CONFIG.park);
    assert.ok(Math.abs(house.z) + house.d / 2 < CONFIG.park);
    positions.add(`${house.x},${house.z}`);
    const doorApproachZ = house.z + house.d / 2 + 1;
    assert.ok(Math.abs(doorApproachZ) < CONFIG.park);
  }
  assert.equal(positions.size, CONFIG.houses.length);
});
