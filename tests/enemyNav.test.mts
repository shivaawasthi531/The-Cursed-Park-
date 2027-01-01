import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../src/shared/config.ts';
import { buildDefaultParkPatrol, EnemyMovement } from '../src/enemy/movement.ts';

test('default patrol cycle visits all 5 houses and main paths', () => {
  const patrol = buildDefaultParkPatrol();
  const visitedHouses = new Set<number>();
  for (const pt of patrol) {
    if (pt.houseIndex !== undefined && pt.inspectSeconds) {
      visitedHouses.add(pt.houseIndex);
    }
  }
  assert.deepEqual([...visitedHouses].sort(), [0, 1, 2, 3, 4]);
  assert.ok(patrol.some(p => p.x === 0 && p.z >= 50), 'visits south main path');
  assert.ok(patrol.some(p => p.x >= 28 && p.z === 0), 'visits east main path');
  assert.ok(patrol.some(p => p.x <= -28 && p.z === 0), 'visits west main path');
  assert.ok(patrol.some(p => p.x === 0 && p.z <= -35), 'visits north main path');
});

test('real Rapier physics routes around trees/poles, enters house doorway, and respects locked house', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  // Ground
  world.createCollider(RAPIER.ColliderDesc.cuboid(CONFIG.park, 0.5, CONFIG.park).setTranslation(0, -0.5, 0));

  // House 0 (Garden Shed): x=-32, z=-26, w=6, d=5, 1.4m front doorway at (-32, -23.5)
  const h = CONFIG.houses[0];
  const front = h.z + h.d / 2;
  const side = (h.w - 1.4) / 2;
  world.createCollider(RAPIER.ColliderDesc.cuboid(h.w / 2, 1.5, 0.125).setTranslation(h.x, 1.5, h.z - h.d / 2));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.125, 1.5, h.d / 2).setTranslation(h.x - h.w / 2, 1.5, h.z));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.125, 1.5, h.d / 2).setTranslation(h.x + h.w / 2, 1.5, h.z));
  for (const s of [-1, 1]) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(side / 2, 1.5, 0.125).setTranslation(h.x + s * (0.7 + side / 2), 1.5, front),
    );
  }

  // Narrow tree trunk (0.5m wide) and lamp pole (0.3m wide) directly on the approach lane
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.25, 1.6, 0.25).setTranslation(-32, 1.6, -18));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.15, 2.0, 0.15).setTranslation(-32, 2.0, -21));
  world.step();

  const mover = new EnemyMovement({
    physics: world,
    startPosition: { x: -32, y: 0, z: -14 },
    canEnterHouse: idx => idx !== 4,
  });

  // Locked house 4 (CCTV) interior must be unwalkable / rejected
  const cctv = CONFIG.houses[4];
  assert.equal(mover.isWalkable({ x: cctv.x, y: 0, z: cctv.z }), false);
  assert.equal(mover.setDestination({ x: cctv.x, y: 0, z: cctv.z }), false);

  // Unlocked house 0 interior must be reachable around the tree, pole, and through the 1.4m doorway
  const ok = mover.setDestination({ x: h.x, y: 0, z: h.z + 0.4 });
  assert.equal(ok, true, 'finds path into house 0 around tree and pole');

  let enteredHouse = false;
  for (let i = 0; i < 600; i += 1) {
    const step = mover.update(1 / 60, 2.8);
    world.step();
    const p = step.position;
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
    if (Math.hypot(p.x - h.x, p.z - (h.z + 0.4)) < 1.2) {
      enteredHouse = true;
      break;
    }
    if (step.reachedEnd) break;
  }
  assert.equal(enteredHouse, true, 'actually walks through doorway into house without getting stuck on tree/pole');
});
