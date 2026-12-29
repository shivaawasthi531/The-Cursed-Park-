import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { emit, on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from './textures';

export function createTunnels(scene: THREE.Scene, physics: RAPIER.World,
  inv: { has(i: string): boolean; use(i: string): void }) {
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
  const boards = [0.5, 1.2, 1.9].map(y => box(wood, 14, y, -36, 2.4, 0.35, 0.12));
  const chalk = new THREE.MeshBasicMaterial({ color: 0xcccccc });
  for (let z = -38; z > -47; z -= 3) {
    const mark = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 3), chalk);
    mark.position.set(12.87, 1.4, z); mark.rotation.x = -Math.PI / 2; mark.scale.x = 0.1;
    scene.add(mark);
  }
  const lockZ = Math.random() < 0.5 ? -46.8 : -43;
  const lock = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 20), new THREE.MeshBasicMaterial({ color: 0xc8a040 }));
  lock.position.set(14.6, 0.5, lockZ);
  scene.add(lock);

  let drained = false, open = false;
  on('puzzleSolved', ({ reward }) => { if (reward === 'tunnel') drained = true; });
  on('itemUsed', ({ item }) => {
    if (item !== 'hammer') return;
    open = true;
    for (const b of boards) { scene.remove(b.mesh); physics.removeCollider(b.col, false); }
  });
  return (p: Vec3, use: boolean) => {
    if (!open && Math.hypot(14 - p.x, -36 - p.z) < 2) {
      if (!drained) return 'The tunnel is flooded';
      if (!inv.has('hammer')) return 'You need something to break these boards';
      if (use) inv.use('hammer');
      return 'Press E to break the boards';
    }
    if (lock.visible && Math.hypot(14.6 - p.x, lockZ - p.z) < 1.4) {
      if (use) { lock.visible = false; emit('puzzleSolved', { reward: 'lock' }); }
      return 'Press E to take the door lock';
    }
    return '';
  };
}