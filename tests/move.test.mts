import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../src/shared/config.ts';

test('fixed-step Rapier controller moves at least 2.5 m in all four directions', async () => {
  await RAPIER.init();
  for (const [x, z] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(70, 0.5, 70).setTranslation(0, -0.5, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.9, 0.05, 0.275).setTranslation(3, 0.5, 10.2));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.15, 2, 0.15).setTranslation(2.8, 2, -6));
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(CONFIG.spawn.x, 0.87, CONFIG.spawn.z));
    const collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), body);
    const controller = world.createCharacterController(0.02);
    controller.setSlideEnabled(true);
    controller.enableAutostep(0.35, 0.2, true);
    controller.enableSnapToGround(0.22);
    controller.setMaxSlopeClimbAngle(48 * Math.PI / 180);
    controller.setMinSlopeSlideAngle(58 * Math.PI / 180);
    for (let i = 0; i < 60; i++) {
      const p = body.translation();
      controller.computeColliderMovement(collider, { x: x * CONFIG.walk / 60, y: -0.002, z: z * CONFIG.walk / 60 });
      const moved = controller.computedMovement();
      body.setNextKinematicTranslation({ x: p.x + moved.x, y: p.y + moved.y, z: p.z + moved.z });
      world.timestep = 1 / 60;
      world.step();
    }
    const p = body.translation();
    assert.ok(Math.hypot(p.x - CONFIG.spawn.x, p.z - CONFIG.spawn.z) >= 2.5, `direction ${x},${z} moved only ${Math.hypot(p.x - CONFIG.spawn.x, p.z - CONFIG.spawn.z)} m`);
    world.free();
  }
});
