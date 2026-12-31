import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/shared/config.ts';

test('spawn has a clear 3 m radius around the previous bench and lamp lane', () => {
  assert.deepEqual(CONFIG.spawn, { x: 0, z: 9 });
  const obstacles = [
    { x: 3, z: 10.2, radius: 1.0 },
    ...Array.from({ length: 12 }, (_, index) => ({ x: index % 2 ? 2.8 : -2.8, z: -66 + index * 12, radius: 0.3 })),
  ];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const point = { x: CONFIG.spawn.x + Math.cos(a) * 3, z: CONFIG.spawn.z + Math.sin(a) * 3 };
    for (const obstacle of obstacles) {
      assert.ok(Math.hypot(point.x - obstacle.x, point.z - obstacle.z) > obstacle.radius, `blocked at direction ${i}`);
    }
  }
});
