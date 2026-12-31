import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { emit, on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from './textures';
import { loadModel } from './models';

export function createTunnels(scene: THREE.Scene, physics: RAPIER.World,
  inv: { has(i: string): boolean; isEquipped(i: string): boolean; use(i: string, target?: string): boolean }, onBreak?: () => void) {
  const brick = pbr(0x2a1512, 0x6a382a, 'brick', 4), wood = pbr(0x241409, 0x6d4a2c, 'wood');
  const box = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z); scene.add(mesh);
    const col = physics.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z));
    return { mesh, col };
  };
  for (const x of [12.7, 15.3]) box(brick, x, 1.3, -42, 0.3, 2.6, 12);
  box(brick, 14, 1.3, -48, 2.9, 2.6, 0.3);
  box(brick, 14, 2.7, -42, 2.9, 0.2, 12);
  const boards = [0.5, 1.2, 1.9].map((y, index) => {
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(14, y, -36));
    const collider = physics.createCollider(RAPIER.ColliderDesc.cuboid(1.05, 0.16, 0.06).setDensity(0.9).setFriction(0.6), body);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.32, 0.12), wood);
    mesh.position.set(14, y, -36); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    return { body, collider, mesh, index };
  });
  const dustCount = 18;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustVelocity = Array.from({ length: dustCount }, () => new THREE.Vector3());
  const dustLife = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i += 1) dustPositions[i * 3 + 1] = -50;
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: 0xb7966c, size: 0.08, transparent: true, opacity: 0.8, depthWrite: false }));
  dust.frustumCulled = false; scene.add(dust);
  let dustActive = false;
  const breakBoards = (position: Vec3) => {
    if (open) return;
    open = true;
    onBreak?.();
    emit('playerNoise', { position, loudness: 1.25 });
    boards.forEach((board, index) => {
      board.collider.setSensor(true);
      board.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      board.body.setAngularDamping(0.45);
      board.body.setLinearDamping(0.15);
      board.body.setTranslation({ x: 14, y: board.body.translation().y, z: -35.6 }, true);
      board.body.applyImpulse({ x: (index - 1) * 1.1, y: 0.6, z: 2.6 }, true);
      board.body.applyTorqueImpulse({ x: 1.4, y: (index - 1) * 0.6, z: (index % 2 ? 0.9 : -0.9) }, true);
    });
    dustActive = true;
    for (let i = 0; i < dustCount; i += 1) {
      dustPositions[i * 3] = 14 + (Math.random() - 0.5) * 2.2;
      dustPositions[i * 3 + 1] = 1 + Math.random() * 1.5;
      dustPositions[i * 3 + 2] = -36 + (Math.random() - 0.5) * 0.35;
      dustVelocity[i].set((Math.random() - 0.5) * 2, 0.5 + Math.random() * 2, (Math.random() - 0.5) * 1.2);
      dustLife[i] = 0.5 + Math.random() * 0.6;
    }
    dustGeometry.attributes.position.needsUpdate = true;
  };
  const chalk = new THREE.MeshBasicMaterial({ color: 0xcccccc });
  for (let z = -38; z > -47; z -= 3) {
    const mark = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 3), chalk);
    mark.position.set(12.87, 1.4, z); mark.rotation.x = -Math.PI / 2; mark.scale.x = 0.1;
    scene.add(mark);
  }
  const lockZ = Math.random() < 0.5 ? -46.8 : -43;
  const lock = loadModel('old_lock_and_key', 0.34);
  lock.position.set(14.6, 0.5, lockZ);
  scene.add(lock);

  let drained = false, open = false;
  on('puzzleSolved', ({ reward }) => { if (reward === 'tunnel') drained = true; });
  const interact = (p: Vec3, use: boolean) => {
    if (!open && Math.hypot(14 - p.x, -36 - p.z) < 2) {
      if (!drained) return 'The tunnel is flooded';
      if (!inv.has('hammer')) return 'You need a hammer to break these boards';
      if (!inv.isEquipped('hammer')) return 'Equip the hammer to break the planks';
      if (use && inv.use('hammer', 'tunnelBoards')) breakBoards({ x: 14, y: 1.2, z: -36 });
      return 'Press E to break the boards';
    }
    if (lock.visible && Math.hypot(14.6 - p.x, lockZ - p.z) < 1.4) {
      if (use) { lock.visible = false; emit('puzzleSolved', { reward: 'lock' }); }
      return 'Press E to take the door lock';
    }
    return '';
  };
  const update = (dt: number) => {
    boards.forEach(board => {
      const position = board.body.translation();
      const rotation = board.body.rotation();
      board.mesh.position.set(position.x, position.y, position.z);
      board.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    });
    if (dustActive) {
      const positions = dustGeometry.attributes.position as THREE.BufferAttribute;
      let alive = false;
      for (let i = 0; i < dustCount; i += 1) {
        if (dustLife[i] <= 0) { positions.setY(i, -50); continue; }
        alive = true; dustLife[i] -= dt; dustVelocity[i].y -= 4 * dt;
        positions.setXYZ(i, positions.getX(i) + dustVelocity[i].x * dt, positions.getY(i) + dustVelocity[i].y * dt, positions.getZ(i) + dustVelocity[i].z * dt);
      }
      positions.needsUpdate = true;
      if (!alive) dustActive = false;
    }
  };
  return Object.assign(interact, { update });
}
