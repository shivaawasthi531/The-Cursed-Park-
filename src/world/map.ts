import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../shared/config';
import type { HideSpot, Vec3 } from '../shared/types';
import { breakTiling, pbr } from './textures';
import { applyBoxUvScale, createScatter, rng, tint, type InstanceTransform } from './instancing';

import { SIDE_PATHS, onPath } from './path';

export function createMap(scene: THREE.Scene, physics: RAPIER.World) {
  const P = CONFIG.park;
  const { scatter, at, atS } = createScatter(scene);
  const uneven = (x: number, z: number, offset: number) => {
    const value = Math.sin(x * 127.1 + z * 311.7 + offset * 74.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const grass = pbr(0x14200f, 0x3d5030, 'grass', 50, 0.94, 2, { tileM: 1.4, seed: 11 });
  const path = pbr(0x35302a, 0x756d60, 'stone', 1, 0.92, 3, { tileM: 1.6, seed: 23, weather: 0.5 });
  const brick = pbr(0x3a1d18, 0x8a4a38, 'brick', 2, 0.86, 4, { tileM: 1.8, seed: 37, weather: 0.22 });
  const wood = pbr(0x241409, 0x6d4a2c, 'wood', 1, 0.8, 3, { tileM: 1.5, seed: 41, weather: 0.35 });
  const bark = pbr(0x140e09, 0x4a3828, 'bark', 2, 1, 5, { tileM: 1.5, seed: 53, weather: 0.3 });
  const leaf = pbr(0x08150c, 0x254a2c, 'rough', 3, 0.9, 6, { seed: 67 });
  const stone = pbr(0x25272a, 0x62666c, 'stone', 2, 0.9, 5, { tileM: 1.5, seed: 71, weather: 0.18 });
  const iron = pbr(0x15171a, 0x44484f, 'rust', 1, 0.5, 2, { tileM: 1.2, seed: 83, weather: 0.4 });
  iron.metalness = 0.7;
  const trail = pbr(0x35302a, 0x756d60, 'stone', 1, 0.92, 3, { tileM: 1.6, seed: 23, weather: 0.5 });
  breakTiling(grass, 0.012, 0.1);
  breakTiling(path, 0.018, 0.12);
  breakTiling(brick, 0.04, 0.1);
  breakTiling(wood, 0.035, 0.1);
  const boxBatches = new Map<string, { material: THREE.Material; geometry: THREE.BoxGeometry; items: InstanceTransform[] }>();
  path.map!.repeat.set(2, 70);
  path.normalMap!.repeat.set(2, 70);
  path.roughnessMap!.repeat.set(2, 70);

  const solid = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    physics.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z));
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const box = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, collide = true) => {
    if (collide) solid(x, y, z, w, h, d);
    const geometry = new THREE.BoxGeometry(w, h, d);
    applyBoxUvScale(geometry, m);
    return add(geometry, m, x, y, z);
  };
  function ibox(
    material: THREE.Material, x: number, y: number, z: number,
    w: number, h: number, d: number, collide = false,
    rotation: { ry?: number; rz?: number; color?: THREE.ColorRepresentation } = {},
  ): void {
    if (collide) solid(x, y, z, w, h, d);
    const key = `${material.id}:${w},${h},${d}`;
    let batch = boxBatches.get(key);
    if (!batch) {
      const geometry = new THREE.BoxGeometry(w, h, d);
      applyBoxUvScale(geometry, material);
      batch = { material, geometry, items: [] };
      boxBatches.set(key, batch);
    }
    batch.items.push({
      m: at(x, y, z, 1, rotation.ry ?? 0, rotation.rz ?? 0),
      color: rotation.color,
    });
  }

  // ground and paths
  add(new THREE.PlaneGeometry(P * 2, P * 2), grass, 0, 0, 0).rotation.x = -Math.PI / 2;
  solid(0, -0.5, 0, P * 2, 1, P * 2);
  box(path, 0, 0.01, 0, 4, 0.02, P * 2, false);
  box(path, 0, 0.012, 0, 4, 0.02, P * 2, false).rotation.y = Math.PI / 2;
  SIDE_PATHS.forEach((s, i) => box(trail, s.x, 0.014 + i * 0.0005, s.z, s.w, 0.02, s.d, false));

  // fence with spikes and two park gates
  const bars: InstanceTransform[] = [], tips: InstanceTransform[] = [];
  const bar = (x: number, z: number) => {
    const leanX = (uneven(x, z, 1) - 0.5) * 0.05;
    const leanZ = (uneven(x, z, 2) - 0.5) * 0.05;
    const heightScale = 0.985 + uneven(x, z, 3) * 0.03;
    const rust = new THREE.Color(0.9 + uneven(x, z, 4) * 0.16, 0.88 + uneven(x, z, 5) * 0.16, 0.86 + uneven(x, z, 6) * 0.16);
    bars.push({ m: atS(x, 1.3, z, 1, heightScale, 1, leanX, 0, leanZ), color: rust });
    tips.push({
      m: atS(
        x + Math.sin(leanX) * 1.3 * heightScale,
        1.3 + 1.3 * heightScale + 0.12,
        z - Math.sin(leanZ) * 1.3 * heightScale,
        1, 1, 1, leanX, 0, leanZ,
      ),
      color: rust,
    });
  };
  for (let i = -P; i <= P; i += 0.6) {
    bar(-P, i); bar(P, i);
    if (Math.abs(i) > 2.5) { bar(i, -P); bar(i, P); }
  }
  scatter(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), iron, bars);
  scatter(new THREE.ConeGeometry(0.07, 0.25, 6), iron, tips);
  for (const s of [-P, P]) {
    solid(s, 1.5, 0, 0.3, 3, P * 2);
    solid(0, 1.5, s, P * 2, 3, 0.3);
    for (const y of [0.4, 2.3]) {
      ibox(iron, s, y, 0, 0.1, 0.1, P * 2);
      ibox(iron, 0, y, s, P * 2, 0.1, 0.1);
    }
    for (const gx of [-2.6, 2.6]) {
      ibox(brick, gx, 1.8, s, 0.8, 3.6, 0.8);
      ibox(stone, gx, 3.7, s, 1, 0.2, 1);
    }
    for (let x = -2; x <= 2; x += 0.25) ibox(iron, x, 1.5, s, 0.06, 3, 0.06);
    add(new THREE.TorusGeometry(2.6, 0.08, 8, 32, Math.PI), iron, 0, 3.6, s);
  }

  // Structural walls, unique roofs/gables, and hinged door leaves stay individual.
  // houses with double gates facing +z
  const doors: { x: number; z: number; open: boolean; a: number; col: RAPIER.Collider; leaves: THREE.Group[] }[] = [];
  const leafGeo = new THREE.BoxGeometry(0.68, 2.38, 0.08);
  const strapGeo = new THREE.BoxGeometry(0.62, 0.09, 0.12);
  const ringGeo = new THREE.TorusGeometry(0.07, 0.015, 8, 16);
  const pane = new THREE.MeshStandardMaterial({ color: 0x0a0d14, emissive: 0x3a2808, roughness: 0.2 });

  function house(x: number, z: number, w: number, d: number, wall: THREE.Material) {
    const h = 3, t = 0.25, side = (w - 1.4) / 2, front = z + d / 2;
    box(wall, x, h / 2, z - d / 2, w, h, t);
    box(wall, x - w / 2, h / 2, z, t, h, d);
    box(wall, x + w / 2, h / 2, z, t, h, d);
    for (const s of [-1, 1]) {
      const wx = x + s * (0.7 + side / 2);
      box(wall, wx, h / 2, front, side, h, t);
      ibox(stone, wx, 0.2, front, side + 0.1, 0.4, t + 0.15);
      ibox(pane, wx, 1.7, front + 0.14, 1, 0.9, 0.04);
      for (const y of [1.22, 1.7, 2.18]) ibox(wood, wx, y, front + 0.18, 1.14, 0.07, 0.07);
      for (const o of [-0.53, 0, 0.53]) ibox(wood, wx + o, 1.7, front + 0.18, 0.07, 1, 0.07);
      for (const cz of [z - d / 2, front]) ibox(stone, x + s * w / 2, h / 2, cz, 0.4, h, 0.4);
      ibox(stone, x + s * 0.8, 1.25, front, 0.2, 2.5, 0.4);
    }
    ibox(wall, x, 2.7, front, 1.4, 0.6, t, true);
    ibox(stone, x, 2.5, front, 1.8, 0.2, 0.42);
    ibox(stone, x, 0.04, front + 0.5, 2, 0.08, 0.8);

    const half = w / 2 + 0.4, angle = Math.atan(1.6 / half);
    for (const s of [-1, 1])
      box(wood, x + s * half / 2, h + 0.8, z, Math.hypot(half, 1.6), 0.14, d + 0.7, false).rotation.z = -s * angle;
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 1.55)]);
    const gable = new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false });
    for (const gz of [z - d / 2 - 0.1, front - 0.1]) add(gable, wall, x, h, gz);
    ibox(brick, x + w / 4, h + 1.5, z - d / 4, 0.5, 1.4, 0.5);

    const leaves = [-1, 1].map(s => {
      const g = new THREE.Group();
      g.position.set(x + s * 0.7, 1.21, front);
      const panel = new THREE.Mesh(leafGeo, wood);
      panel.position.x = -s * 0.35;
      for (const y of [-0.8, 0, 0.8]) {
        const strap = new THREE.Mesh(strapGeo, iron);
        strap.position.y = y;
        panel.add(strap);
      }
      const ring = new THREE.Mesh(ringGeo, iron);
      ring.position.set(-s * 0.22, -0.15, 0.08);
      panel.add(ring);
      g.add(panel);
      scene.add(g);
      return g;
    });
    doors.push({ x, z: front, open: false, a: 0, col: solid(x, 1.2, front, 1.4, 2.4, 0.15), leaves });
  }
  CONFIG.houses.forEach(({ x, z, w, d }, i) => house(x, z, w, d, i === 1 || i === 2 ? brick : wood));

  // hide spots: shed, control room, mirror house
  const hideSpots: HideSpot[] = [0, 2, 3].map(i => ({
    x: CONFIG.houses[i].x,
    z: CONFIG.houses[i].z - CONFIG.houses[i].d / 2 + 0.7,
  }));
  for (const s of hideSpots) ibox(wood, s.x + 1.6, 1, s.z, 0.9, 2, 0.7, true);

  // trees
  const trunks: InstanceTransform[] = [], limbs: InstanceTransform[] = [], crowns: InstanceTransform[] = [];
  for (let tries = 0; trunks.length < 280 && tries < 5000; tries++) {
    const x = (Math.random() - 0.5) * (P * 2 - 3), z = (Math.random() - 0.5) * (P * 2 - 3);
    if (Math.abs(x) < 4.5 || Math.abs(z) < 4.5 || Math.hypot(x, z) < 14) continue;
    if (CONFIG.houses.some(house => Math.abs(x - house.x) < house.w / 2 + 5 && Math.abs(z - house.z) < house.d / 2 + 5)) continue;
    if (Math.abs(x - 14) < 4 && z < -33 && z > -52) continue; // tunnel area
    if (onPath(x, z, 2)) continue;
    const s = 0.8 + Math.random() * 0.6, r = Math.random() * 6;
    const trunkTint = new THREE.Color(0.9 + (s - 0.8) * 0.12, 0.9 + r / 6 * 0.12, 0.9 + (1.4 - s) * 0.1);
    trunks.push({ m: at(x, 1.6 * s, z, s, r), color: trunkTint });
    for (let k = 0; k < 3; k++) limbs.push({
      m: at(x, (2.1 + k * 0.4) * s, z, s, r + k * 2.1, 0.9),
      color: new THREE.Color(0.88 + (s - 0.8) * 0.12, 0.9 + r / 6 * 0.15, 0.87 + k * 0.035),
    });
    crowns.push(
      {
        m: atS(x, 3.9 * s, z, s * (0.9 + (s - 0.8) * 0.2), s * (0.85 + r / 6 * 0.25), s * (0.9 + r / 6 * 0.2), 0, r),
        color: new THREE.Color(0.86 + r / 6 * 0.16, 0.9 + (s - 0.8) * 0.15, 0.88 + r / 6 * 0.12),
      },
      {
        m: atS(x + 0.6, 4.7 * s, z - 0.4, s * 0.7, s * (0.48 + (s - 0.8) * 0.2), s * (0.65 + r / 6 * 0.2), 0, r + 2),
        color: new THREE.Color(0.9 + r / 6 * 0.1, 0.87 + (s - 0.8) * 0.14, 0.84 + r / 6 * 0.16),
      },
    );
    solid(x, 1.6, z, 0.5, 3.2, 0.5);
  }
  const crown = new THREE.IcosahedronGeometry(1.4, 3);
  const pos = crown.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.multiplyScalar(1 + 0.25 * Math.sin(v.x * 5) * Math.sin(v.y * 6) * Math.sin(v.z * 7));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  crown.computeVertexNormals();
  scatter(new THREE.CylinderGeometry(0.17, 0.34, 3.2, 10), bark, trunks);
  scatter(new THREE.CylinderGeometry(0.03, 0.1, 1.8, 6).translate(0, 0.9, 0), bark, limbs);
  scatter(crown, leaf, crowns);

  // benches
  for (const [x, z] of [[3, 10.2], [-3, -20], [30, 3], [-42, -3]]) {
    ibox(wood, x, 0.5, z, 1.8, 0.1, 0.55, true, { color: tint(Math.random, 0.12) });
    ibox(wood, x, 0.9, z + 0.3, 1.8, 0.45, 0.08, false, { color: tint(Math.random, 0.12) });
    for (const s of [-0.8, 0.8]) ibox(iron, x + s, 0.25, z, 0.1, 0.5, 0.5, false, { color: tint(Math.random, 0.1) });
  }

  // pole lights
  const bulb = new THREE.MeshStandardMaterial({ color: 0x332200, emissive: 0xffa640, emissiveIntensity: 3 });
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g2 = c.getContext('2d')!, grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,175,80,1)');
  grad.addColorStop(1, 'rgba(255,175,80,0)');
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 64, 64);
  const haloMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 });

  const bases: THREE.Matrix4[] = [], poles: THREE.Matrix4[] = [], arms: THREE.Matrix4[] = [];
  const caps: THREE.Matrix4[] = [], rims: THREE.Matrix4[] = [], bulbs: THREE.Matrix4[] = [];
  const lamps: THREE.Vector3[] = [];
  function lamp(x: number, z: number, dx: number, dz: number) {
    const ry = Math.atan2(-dz, dx), lx = x + dx * 0.7, lz = z + dz * 0.7;
    bases.push(at(x, 0.2, z));
    poles.push(at(x, 2, z));
    arms.push(at(x, 3.6, z, 1, ry));
    caps.push(at(lx, 3.5, lz));
    rims.push(at(lx, 3.05, lz));
    bulbs.push(at(lx, 3.23, lz));
    const halo = new THREE.Sprite(haloMat);
    // Light halos remain camera-facing sprites rather than static mesh instances.
    halo.position.set(lx, 3.23, lz);
    halo.scale.setScalar(2.2);
    scene.add(halo);
    lamps.push(halo.position);
    solid(x, 2, z, 0.3, 4, 0.3);
  }
  for (let n = -66, i = 0; n <= 66; n += 12, i++) {
    const s = i % 2 ? 1 : -1;
    lamp(s * 2.8, n, -s, 0);
    lamp(n, s * 2.8, 0, -s);
  }
  for (const h of CONFIG.houses) // lamps along the side paths
    for (let t = 8; t < Math.abs(h.x) - 6; t += 10) lamp(Math.sign(h.x) * t, h.z + h.d / 2 + 1, 0, 1);
  scatter(new THREE.CylinderGeometry(0.16, 0.24, 0.4, 10), stone, bases);
  scatter(new THREE.CylinderGeometry(0.05, 0.09, 3.3, 10), iron, poles);
  scatter(new THREE.BoxGeometry(0.75, 0.07, 0.07).translate(0.35, 0, 0), iron, arms);
  scatter(new THREE.ConeGeometry(0.28, 0.2, 8), iron, caps);
  scatter(new THREE.TorusGeometry(0.15, 0.025, 6, 12).rotateX(Math.PI / 2), iron, rims);
  scatter(new THREE.SphereGeometry(0.14, 12, 8), bulb, bulbs);

  // 5 real lights, moved to the nearest lamps (good for FPS)
  const lights = Array.from({ length: 5 }, () => {
    const l = new THREE.PointLight(0xffa640, 22, 14, 2);
    scene.add(l);
    return l;
  });

  function update(dt: number, p: Vec3, use: boolean): string {
    const dist = (q: THREE.Vector3) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    const near = [...lamps].sort((a, b) => dist(a) - dist(b));
    lights.forEach((l, i) => l.position.copy(near[i]));
    let text = '';
    for (const d of doors) {
      const gap = Math.hypot(d.x - p.x, d.z - p.z);
      if (gap < 2.2) {
        if (use && !(d.open && gap < 0.9)) {
          d.open = !d.open;
          d.col.setEnabled(!d.open);
        }
        text = d.open ? 'Press E to close the gate' : 'Press E to open the gate';
      }
      d.a = THREE.MathUtils.damp(d.a, d.open ? 1.8 : 0, 5, dt);
      d.leaves.forEach((door, i) => (door.rotation.y = (i ? 1 : -1) * d.a));
    }
    return text;
  }
  addGroundDecor();
  for (const batch of boxBatches.values()) scatter(batch.geometry, batch.material, batch.items);

  return { hideSpots, update };

  function addGroundDecor(): void {
    const random = rng(0x71a551);
    const tufts: InstanceTransform[] = [];
    const rocks: InstanceTransform[] = [];
    const inHouse = (x: number, z: number) => CONFIG.houses.some(h =>
      Math.abs(x - h.x) < h.w / 2 + 1.2 && Math.abs(z - h.z) < h.d / 2 + 1.2);
    const validGround = (x: number, z: number) =>
      Math.abs(x) < P - 2 && Math.abs(z) < P - 2 &&
      Math.abs(x) >= 2.6 && Math.abs(z) >= 2.6 && !inHouse(x, z) && !onPath(x, z, 0.4);
    let attempts = 0;
    while (tufts.length < 1500 && attempts++ < 12000) {
      const x = (random() * 2 - 1) * (P - 2), z = (random() * 2 - 1) * (P - 2);
      if (!validGround(x, z)) continue;
      tufts.push({
        m: atS(x, 0.02, z, 0.72 + random() * 0.65, 0.72 + random() * 0.55, 0.72 + random() * 0.65, 0, random() * Math.PI * 2),
        color: tint(random, 0.12),
      });
    }
    attempts = 0;
    while (rocks.length < 150 && attempts++ < 4000) {
      const x = (random() * 2 - 1) * (P - 2), z = (random() * 2 - 1) * (P - 2);
      if (!validGround(x, z)) continue;
      const sx = 0.18 + random() * 0.48, sy = 0.12 + random() * 0.22, sz = 0.18 + random() * 0.42;
      rocks.push({ m: atS(x, sy * 0.55, z, sx, sy, sz, random() * 0.2, random() * Math.PI, random() * 0.2), color: tint(random, 0.1) });
    }

    const bladeGeometries: THREE.BufferGeometry[] = [];
    for (let blade = 0; blade < 6; blade++) {
      const geometry = new THREE.ConeGeometry(0.035 + random() * 0.025, 0.42 + random() * 0.32, 3);
      geometry.rotateZ((random() - 0.5) * 0.5);
      geometry.rotateY(random() * Math.PI * 2);
      geometry.translate((random() - 0.5) * 0.18, 0.2, (random() - 0.5) * 0.18);
      const position = geometry.getAttribute('position');
      const colors: number[] = [];
      const root = new THREE.Color(0x1b2418), tip = new THREE.Color(0x91a36b);
      for (let i = 0; i < position.count; i++) {
        const ratio = THREE.MathUtils.clamp(position.getY(i) / 0.52, 0, 1);
        const color = root.clone().lerp(tip, ratio * (0.8 + random() * 0.2));
        colors.push(color.r, color.g, color.b);
      }
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      bladeGeometries.push(geometry);
    }
    const tuftGeometry = mergeGeometries(bladeGeometries, false);
    for (const geometry of bladeGeometries) geometry.dispose();
    if (!tuftGeometry) throw new Error('Unable to merge procedural grass blades');
    const tuftMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.96 });
    scatter(tuftGeometry, tuftMaterial, tufts, { castShadow: false, receiveShadow: true });

    const rockGeometry = new THREE.IcosahedronGeometry(1, 1);
    const rockPositions = rockGeometry.getAttribute('position');
    for (let i = 0; i < rockPositions.count; i++) {
      const x = rockPositions.getX(i), y = rockPositions.getY(i), z = rockPositions.getZ(i);
      const displacement = 0.82 + random() * 0.34;
      rockPositions.setXYZ(i, x * displacement, y * displacement, z * displacement);
    }
    rockPositions.needsUpdate = true;
    rockGeometry.computeVertexNormals();
    scatter(rockGeometry, stone, rocks, { castShadow: false, receiveShadow: true });
  }
}