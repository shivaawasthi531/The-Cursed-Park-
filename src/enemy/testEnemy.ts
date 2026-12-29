import * as THREE from 'three';
import { emit, on } from '../shared/events';
import type { PlayerState } from '../shared/types';

export function createTestEnemy(scene: THREE.Scene) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x2a3028 });
  const eye = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); g.add(p); return p;
  };
  part(new THREE.CapsuleGeometry(0.35, 0.9, 6, 12), skin, 0, 1, 0).rotation.x = 0.35;
  part(new THREE.SphereGeometry(0.26, 16, 12), skin, 0, 1.75, 0.35);
  for (const s of [-1, 1]) {
    part(new THREE.SphereGeometry(0.04, 8, 8), eye, s * 0.1, 1.8, 0.58);
    part(new THREE.CylinderGeometry(0.07, 0.04, 1, 8), skin, s * 0.45, 0.9, 0.3).rotation.x = -0.5;
    part(new THREE.ConeGeometry(0.05, 0.3, 6), skin, s * 0.45, 0.4, 0.6).rotation.x = 2.4;
  }
  g.position.set(0, 0, -30);
  scene.add(g);

  const points = [[0, -30], [0, 30], [30, 0], [-30, 0]];
  let next = 0, heard: THREE.Vector3 | null = null;
  on('playerNoise', ({ position, loudness }) => {
    if (g.position.distanceTo(new THREE.Vector3(position.x, 0, position.z)) < loudness * 14)
      heard = new THREE.Vector3(position.x, 0, position.z);
  });

  return (dt: number, p: PlayerState) => {
    const player = new THREE.Vector3(p.position.x, 0, p.position.z);
    const dist = g.position.distanceTo(player);
    const chase = !p.hidden && dist < 10;
    const target = chase ? player : heard ?? new THREE.Vector3(points[next][0], 0, points[next][1]);
    const dir = target.clone().sub(g.position);
    if (dir.length() < 0.6) {
      if (heard) heard = null; else next = (next + 1) % points.length;
    } else {
      g.position.addScaledVector(dir.normalize(), (chase ? 3.6 : 1.5) * dt);
      g.rotation.y = Math.atan2(dir.x, dir.z);
    }
    if (!p.hidden && dist < 1.1) emit('playerCaught', {});
  };
}