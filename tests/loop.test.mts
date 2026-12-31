import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EnemyMovement } from '../src/enemy/movement.ts';

test('60 seconds of updates for two independent enemy navigation agents stays finite', () => {
  const movers = [
    new EnemyMovement({ startPosition: { x: -20, y: 0, z: -20 }, obstacles: [] }),
    new EnemyMovement({ startPosition: { x: 20, y: 0, z: 20 }, obstacles: [] }),
  ];
  movers[0].setDestination({ x: -8, y: 0, z: -20 });
  movers[1].setDestination({ x: 8, y: 0, z: 20 });
  for (let frame = 0; frame < 3600; frame++) {
    for (let i = 0; i < movers.length; i++) {
      movers[i].update(1 / 60, i === 0 ? 1.25 : 0.9);
      const p = movers[i].getPosition();
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
    }
  }
});
