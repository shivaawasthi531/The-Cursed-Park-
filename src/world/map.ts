import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../shared/config';
import { emit } from '../shared/events';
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
  const grass = pbr(0x11190e, 0x35432a, 'grass', 50, 0.96, 2.2, { tileM: 1.4, seed: 11, weather: 0.38, accent: 0.5 });
  const pathBase = pbr(0x302d2a, 0x69675e, 'stone', 1, 0.97, 4, { tileM: 1.6, seed: 23, weather: 0.9, accent: 0.7 });
  const path = new THREE.MeshPhysicalMaterial({
    map: pathBase.map,
    normalMap: pathBase.normalMap,
    roughnessMap: pathBase.roughnessMap,
    color: 0x85827b,
    roughness: 0.44,
    metalness: 0.06,
    clearcoat: 0.68,
    clearcoatRoughness: 0.18,
  });
  path.userData.tileM = 1.6;
  path.normalScale.set(1.15, 1.15);
  const brick = pbr(0x321b17, 0x794536, 'brick', 2, 0.94, 4.2, { tileM: 1.8, seed: 37, weather: 0.68, accent: 0.7 });
  const wood = pbr(0x201209, 0x604329, 'wood', 1, 0.86, 3, { tileM: 1.5, seed: 41, weather: 0.62 });
  const bark = pbr(0x120d09, 0x423326, 'bark', 2, 1, 5, { tileM: 1.5, seed: 53, weather: 0.48 });
  const leaf = pbr(0x08150c, 0x254a2c, 'rough', 3, 0.9, 6, { seed: 67 });
  const stone = pbr(0x222426, 0x595b5d, 'stone', 2, 0.94, 5, { tileM: 1.5, seed: 71, weather: 0.42 });
  const iron = pbr(0x111315, 0x3e3833, 'rust', 1, 0.64, 2, { tileM: 1.2, seed: 83, weather: 0.72 });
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
    const damaged = uneven(x, z, 7) > 0.91;
    const leanX = (uneven(x, z, 1) - 0.5) * (damaged ? 0.28 : 0.05);
    const leanZ = (uneven(x, z, 2) - 0.5) * (damaged ? 0.28 : 0.05);
    const heightScale = damaged ? 0.5 + uneven(x, z, 3) * 0.24 : 0.985 + uneven(x, z, 3) * 0.03;
    const rust = new THREE.Color(0.9 + uneven(x, z, 4) * 0.16, 0.88 + uneven(x, z, 5) * 0.16, 0.86 + uneven(x, z, 6) * 0.16);
    bars.push({ m: atS(x, 1.3, z, 1, heightScale, 1, leanX, 0, leanZ), color: rust });
    if (!damaged) tips.push({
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
      {
        m: atS(x - 0.78 * s, 3.25 * s, z + 0.48 * s, s * 0.43, s * 0.38, s * 0.46, 0, r + 1.7),
        color: new THREE.Color(0.74 + r / 6 * 0.12, 0.81 + (s - 0.8) * 0.13, 0.74 + r / 6 * 0.12),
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

  // Existing benches keep their positions and collision, with separated, weathered boards.
  for (const [index, [x, z]] of [[3, 10.2], [-3, -20], [30, 3], [-42, -3]].entries()) {
    const benchTint = () => tint(Math.random, 0.16);
    solid(x, 0.5, z, 1.8, 0.1, 0.55);
    for (let plank = 0; plank < 3; plank += 1) {
      const offset = (plank - 1) * 0.17;
      ibox(wood, x, 0.5 + (plank === 1 && index === 2 ? -0.035 : 0), z + offset, 1.78, 0.085, 0.13, false,
        { rz: plank === 1 && index === 2 ? -0.035 : 0, color: benchTint() });
      if (!(index === 2 && plank === 1)) {
        ibox(wood, x, 0.66 + plank * 0.19, z + 0.3 + (plank === 2 && index === 3 ? -0.06 : 0), 1.78, 0.13, 0.075, false,
          { rz: plank === 2 && index === 3 ? -0.08 : 0, color: benchTint() });
      }
    }
    for (const s of [-0.8, 0.8]) ibox(iron, x + s, 0.27, z, 0.1, 0.54, 0.5, false, { color: tint(Math.random, 0.14) });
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
  const lampHalos: THREE.Sprite[] = [];
  function lamp(x: number, z: number, dx: number, dz: number) {
    const ry = Math.atan2(-dz, dx), lx = x + dx * 0.7, lz = z + dz * 0.7;
    bases.push(at(x, 0.2, z));
    poles.push(at(x, 2, z));
    arms.push(at(x, 3.6, z, 1, ry));
    caps.push(at(lx, 3.5, lz));
    rims.push(at(lx, 3.05, lz));
    bulbs.push(at(lx, 3.23, lz));
    const halo = new THREE.Sprite(haloMat.clone());
    // Light halos remain camera-facing sprites rather than static mesh instances.
    halo.position.set(lx, 3.23, lz);
    halo.scale.setScalar(2.2);
    scene.add(halo);
    lamps.push(halo.position);
    lampHalos.push(halo);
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
    const l = new THREE.PointLight(0xffb96f, 16, 11, 2);
    scene.add(l);
    return l;
  });

  const lampFlickers = lamps.map(() => ({ next: 1 + Math.random() * 4, remaining: 0, strength: 1 }));
  const lampCool = new THREE.Color(0x9aabc8);
  const lampWarm = new THREE.Color(0xffb96f);

  // Irregular thin puddles sit on the existing path only; no map collision or layout changes.
  const puddleRandom = rng(0x7a7e2026);
  const puddleCenters: Array<{ x: number; z: number; radius: number }> = [];
  const puddleGeometries: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 24; i += 1) {
    const acrossIndex = Math.floor(i / 2);
    const along = -57 + acrossIndex * 10.2 + (puddleRandom() - 0.5) * 2.8;
    const horizontal = i % 2 === 0;
    const x = horizontal ? along : (puddleRandom() - 0.5) * 1.65;
    const z = horizontal ? (puddleRandom() - 0.5) * 1.65 : along;
    const rx = 0.55 + puddleRandom() * 0.55;
    const rz = 0.3 + puddleRandom() * 0.28;
    const vertices = 8 + Math.floor(puddleRandom() * 4);
    const shape = new THREE.Shape();
    for (let point = 0; point < vertices; point += 1) {
      const angle = (point / vertices) * Math.PI * 2;
      const unevenRadius = 0.78 + puddleRandom() * 0.3;
      const px = Math.cos(angle) * rx * unevenRadius;
      const py = Math.sin(angle) * rz * unevenRadius;
      if (point === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
    }
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape, 2);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(x, 0.031, z);
    puddleGeometries.push(geometry);
    puddleCenters.push({ x, z, radius: Math.max(rx, rz) * 0.82 });
  }
  const puddleGeometry = mergeGeometries(puddleGeometries, false);
  puddleGeometries.forEach(geometry => geometry.dispose());
  if (!puddleGeometry) throw new Error('Unable to merge procedural puddle geometry');
  const ripplePositions = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0)];
  const rippleAges = new Float32Array([5, 5]);
  const puddleMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uViewer: { value: new THREE.Vector3() },
      uLampPositions: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
      uRipplePositions: { value: ripplePositions },
      uRippleAges: { value: rippleAges },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uViewer;
      uniform vec3 uLampPositions[5];
      uniform vec3 uRipplePositions[2];
      uniform float uRippleAges[2];
      varying vec3 vWorldPosition;
      void main() {
        float glint = 0.0;
        for (int i = 0; i < 5; i++) {
          vec2 ray = uLampPositions[i].xz - uViewer.xz;
          float rayLength = max(length(ray), 0.001);
          vec2 direction = ray / rayLength;
          vec2 offset = vWorldPosition.xz - uViewer.xz;
          float along = dot(offset, direction);
          float across = abs(offset.x * -direction.y + offset.y * direction.x);
          float streak = exp(-across * across * 46.0) * exp(-pow((along - rayLength * 0.28) * 0.45, 2.0));
          glint = max(glint, streak);
        }
        glint *= 0.48 + 0.08 * sin(uTime * 1.9 + vWorldPosition.x * 1.8 + vWorldPosition.z * 2.1);
        float rippleLight = 0.0;
        for (int i = 0; i < 2; i++) {
          float age = uRippleAges[i];
          if (age < 1.1) {
            float radius = age * 1.35;
            float distanceFromStep = distance(vWorldPosition.xz, uRipplePositions[i].xz);
            float ring = exp(-pow((distanceFromStep - radius) * 12.0, 2.0));
            rippleLight = max(rippleLight, ring * (1.0 - smoothstep(0.45, 1.1, age)));
          }
        }
        float textureNoise = 0.5 + 0.5 * sin(vWorldPosition.x * 16.0 + sin(vWorldPosition.z * 11.0) + uTime * 0.7);
        vec3 water = mix(vec3(0.012, 0.022, 0.027), vec3(0.035, 0.052, 0.057), textureNoise * 0.34);
        water += vec3(0.52, 0.43, 0.3) * glint;
        water += vec3(0.24, 0.34, 0.37) * rippleLight * 0.5;
        gl_FragColor = vec4(water, 0.62 + glint * 0.2 + rippleLight * 0.12);
      }
    `,
  });
  const puddles = new THREE.Mesh(puddleGeometry, puddleMaterial);
  puddles.frustumCulled = false;
  puddles.renderOrder = 2;
  scene.add(puddles);

  // Tiny splash droplets share one draw call and only live for a fraction of a second.
  const splashCount = 12;
  const splashPositions = new Float32Array(splashCount * 3);
  const splashDrops = Array.from({ length: splashCount }, () => ({ life: 0, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0 }));
  for (let i = 0; i < splashCount; i += 1) splashPositions[i * 3 + 1] = -50;
  const splashGeometry = new THREE.BufferGeometry();
  splashGeometry.setAttribute('position', new THREE.BufferAttribute(splashPositions, 3));
  const splashMapCanvas = document.createElement('canvas'); splashMapCanvas.width = splashMapCanvas.height = 24;
  const splashContext = splashMapCanvas.getContext('2d')!;
  const splashGradient = splashContext.createRadialGradient(12, 12, 0, 12, 12, 12);
  splashGradient.addColorStop(0, 'rgba(255,255,255,1)'); splashGradient.addColorStop(1, 'rgba(255,255,255,0)');
  splashContext.fillStyle = splashGradient; splashContext.fillRect(0, 0, 24, 24);
  const splashes = new THREE.Points(splashGeometry, new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(splashMapCanvas), color: 0xb7d0d2, size: 0.09,
    transparent: true, opacity: 0.7, depthWrite: false, sizeAttenuation: true,
  }));
  splashes.frustumCulled = false;
  scene.add(splashes);

  let lampTime = 0;
  let waterTime = 0;
  let priorPlayer: THREE.Vector3 | null = null;
  let priorEntity: THREE.Vector3 | null = null;
  function rippleOnEntry(position: Vec3, source: 'player' | 'entity'): void {
    const current = new THREE.Vector3(position.x, 0, position.z);
    const key = source === 'player' ? 0 : 1;
    const previous = source === 'player' ? priorPlayer : priorEntity;
    if (previous && current.distanceTo(previous) > 0.05) {
      const wetSpot = puddleCenters.find(puddle => {
        const range = puddle.radius * 0.7;
        const nowDistance = Math.hypot(current.x - puddle.x, current.z - puddle.z);
        const oldDistance = Math.hypot(previous.x - puddle.x, previous.z - puddle.z);
        return nowDistance <= range && oldDistance > range;
      });
      if (wetSpot) {
        ripplePositions[key].set(current.x, 0.035, current.z);
        rippleAges[key] = 0;
        emit('waterSplash', { position: { x: current.x, y: 0, z: current.z }, source });
        const offset = key * 6;
        for (let i = 0; i < 6; i += 1) {
          const angle = puddleRandom() * Math.PI * 2;
          const drop = splashDrops[offset + i];
          drop.life = 0.22 + puddleRandom() * 0.12;
          drop.x = current.x; drop.y = 0.06; drop.z = current.z;
          drop.vx = Math.cos(angle) * (0.28 + puddleRandom() * 0.48);
          drop.vy = 0.42 + puddleRandom() * 0.48;
          drop.vz = Math.sin(angle) * (0.28 + puddleRandom() * 0.48);
        }
      }
    }
    if (source === 'player') priorPlayer = current; else priorEntity = current;
  }

  function update(dt: number, p: Vec3, use: boolean, entityPosition?: Vec3): string {
    lampTime += dt;
    waterTime += dt;
    puddleMaterial.uniforms.uTime.value = waterTime;
    puddleMaterial.uniforms.uViewer.value.set(p.x, p.y + 1.65, p.z);
    rippleAges[0] += dt; rippleAges[1] += dt;
    const dist = (q: THREE.Vector3) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    const near = [...lamps].sort((a, b) => dist(a) - dist(b));
    const entityGap = entityPosition ? Math.hypot(entityPosition.x - p.x, entityPosition.z - p.z) : Infinity;
    const encounter = 1 - THREE.MathUtils.smoothstep(entityGap, 5, 24);
    lampFlickers.forEach((flicker, index) => {
      if (flicker.remaining > 0) {
        flicker.remaining = Math.max(0, flicker.remaining - dt);
        if (flicker.remaining === 0) flicker.strength = 1;
      }
      flicker.next -= dt;
      if (flicker.next <= 0) {
        if (Math.random() < 0.12 + encounter * 0.28) {
          flicker.strength = Math.random() < 0.18 ? 0 : 0.12 + Math.random() * 0.24;
          flicker.remaining = 0.12 + Math.random() * 0.28;
        }
        flicker.next = 1.4 + Math.random() * 4.8;
      }
      const halo = lampHalos[index];
      halo.material.opacity = 0.56 * flicker.strength;
    });
    lights.forEach((l, i) => {
      const lampIndex = lamps.indexOf(near[i]);
      const flicker = lampFlickers[lampIndex];
      l.position.copy(near[i]);
      (puddleMaterial.uniforms.uLampPositions.value as THREE.Vector3[])[i].copy(near[i]);
      const pulse = 0.91 + Math.sin(lampTime * (2.1 + i * 0.17) + i * 2.7) * 0.035 + Math.sin(lampTime * 5.8 + i) * 0.018;
      l.intensity = 16 * pulse * flicker.strength;
      l.color.copy(lampWarm).lerp(lampCool, encounter * 0.42);
    });
    rippleOnEntry(p, 'player');
    if (entityPosition) rippleOnEntry(entityPosition, 'entity');
    const splashAttribute = splashGeometry.getAttribute('position') as THREE.BufferAttribute;
    let loudestSplash = 0;
    for (let i = 0; i < splashCount; i += 1) {
      const drop = splashDrops[i];
      if (drop.life > 0) {
        drop.life -= dt;
        drop.vy -= 2.2 * dt;
        drop.x += drop.vx * dt; drop.y += drop.vy * dt; drop.z += drop.vz * dt;
        splashAttribute.setXYZ(i, drop.x, drop.y, drop.z);
        loudestSplash = Math.max(loudestSplash, drop.life);
      } else splashAttribute.setXYZ(i, 0, -50, 0);
    }
    splashAttribute.needsUpdate = true;
    (splashes.material as THREE.PointsMaterial).opacity = Math.min(0.7, loudestSplash * 2.4);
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
