import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../shared/config';
import { emit, on } from '../shared/events';
import type { HideSpot, Vec3 } from '../shared/types';
import { breakTiling, pbr } from './textures';
import { modelUrl, loadModel as loadSharedModel } from './models';
import { applyBoxUvScale, createScatter, rng, tint, type InstanceTransform } from './instancing';

import { SIDE_PATHS, onPath } from './path';
import { createFootpathDetails } from './footpathDetails';

export function createMap(scene: THREE.Scene, physics: RAPIER.World) {
  const P = CONFIG.park;
  const modelLoader = new GLTFLoader();
  const loadedModels = new Map<string, THREE.Object3D>();
  const pendingModelPositions = new Map<string, THREE.Vector3[]>();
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

  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, groups = 0xFFFFFFFF) =>
    physics.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setCollisionGroups(groups));
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const loadModel = (
    url: string,
    position: THREE.Vector3,
    targetWidth: number,
    targetHeight: number,
    rotationY = 0,
  ) => {
    const key = `${url}|${targetWidth}|${targetHeight}|${rotationY}`;
    const attach = (source: THREE.Object3D, at: THREE.Vector3) => {
      const placement = new THREE.Group();
      placement.position.copy(at);
      placement.add(source.clone(true));
      scene.add(placement);
    };
    const loaded = loadedModels.get(key);
    if (loaded) {
      attach(loaded, position);
      return;
    }
    const waiting = pendingModelPositions.get(key);
    if (waiting) {
      waiting.push(position.clone());
      return;
    }
    pendingModelPositions.set(key, [position.clone()]);
    const filename = url.replace(/^\/?models\//, '');
    modelLoader.load(modelUrl(filename), gltf => {
      const model = gltf.scene;
      model.rotation.y = rotationY;
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const scale = Math.min(targetWidth / Math.max(size.x, size.z, 0.001), targetHeight / Math.max(size.y, 0.001));
      model.scale.setScalar(scale);
      model.updateMatrixWorld(true);
      bounds.setFromObject(model);
      const center = bounds.getCenter(new THREE.Vector3());
      model.position.add(new THREE.Vector3(-center.x, -bounds.min.y, -center.z));
      model.traverse(object => {
        if (object instanceof THREE.Mesh) object.castShadow = object.receiveShadow = true;
      });
      loadedModels.set(key, model);
      for (const at of pendingModelPositions.get(key) ?? []) attach(model, at);
      pendingModelPositions.delete(key);
    }, undefined, error => {
      const failedPositions = pendingModelPositions.get(key) ?? [];
      pendingModelPositions.delete(key);
      console.error(`[map] Failed to load model ${url}:`, error);
      if (url.includes('footpath')) {
        for (const at of failedPositions) {
          const fallback = new THREE.Mesh(
            new THREE.BoxGeometry(targetWidth, 0.08, Math.max(1.1, targetWidth * 0.28)),
            trail,
          );
          applyBoxUvScale(fallback.geometry, trail);
          fallback.position.copy(at);
          fallback.rotation.y = rotationY;
          fallback.castShadow = fallback.receiveShadow = true;
          scene.add(fallback);
        }
      }
    });
  };
  const addFootpathRun = (x: number, z: number, length: number, width: number, alongX: boolean) => {
    const segmentLength = width * (21.15 / 6.02);
    const count = Math.max(1, Math.ceil(length / (segmentLength * 0.9)));
    for (let i = 0; i < count; i += 1) {
      const along = (i - (count - 1) / 2) * length / count;
      loadModel(
        '/models/footpath.glb',
        new THREE.Vector3(x + (alongX ? along : 0), 0.01, z + (alongX ? 0 : along)),
        segmentLength,
        0.8,
        alongX ? 0 : Math.PI / 2,
      );
    }
  };
  const box = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, collide = true, groups = 0xFFFFFFFF) => {
    if (collide) solid(x, y, z, w, h, d, groups);
    const geometry = new THREE.BoxGeometry(w, h, d);
    applyBoxUvScale(geometry, m);
    return add(geometry, m, x, y, z);
  };
  function ibox(
    material: THREE.Material, x: number, y: number, z: number,
    w: number, h: number, d: number, collide = false,
    rotation: { ry?: number; rz?: number; color?: THREE.ColorRepresentation } = {},
    groups = 0xFFFFFFFF,
  ): void {
    if (collide) solid(x, y, z, w, h, d, groups);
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
  addFootpathRun(0, 0, P * 2, 4, true);
  addFootpathRun(0, 0, P * 2, 4, false);
  SIDE_PATHS.forEach(s => addFootpathRun(s.x, s.z, Math.max(s.w, s.d), Math.min(s.w, s.d), s.w >= s.d));
  createFootpathDetails(scene);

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
    solid(-(P + 3) / 2, 1.5, s, P - 3, 3, 0.3);
    solid((P + 3) / 2, 1.5, s, P - 3, 3, 0.3);
    for (const y of [0.4, 2.3]) {
      ibox(iron, s, y, 0, 0.1, 0.1, P * 2);
      ibox(iron, -(P + 3) / 2, y, s, P - 3, 0.1, 0.1);
      ibox(iron, (P + 3) / 2, y, s, P - 3, 0.1, 0.1);
    }
  }

  // Structural walls, unique roofs/gables, and hinged door leaves stay individual.
  // houses with double gates facing +z
  const doors: {
    x: number; z: number; open: boolean; cctv: boolean;
    leaves: Array<{ group: THREE.Group; body: RAPIER.RigidBody; joint: RAPIER.RevoluteImpulseJoint; side: number; unlockedLimitsSet: boolean }>;
  }[] = [];
  let cctvAccess = false;
  let cctvDoorOpened = false;
  let parkLightsOn = false;
  on('puzzleSolved', ({ reward }) => {
    if (reward === 'cctvAccess') cctvAccess = true;
    if (reward === 'power') parkLightsOn = true;
  });
  on('lightsRestored', () => { parkLightsOn = true; });
  const houseLights: Array<{ light: THREE.PointLight; x: number; z: number; style: number; bulb?: THREE.Mesh }> = [];
  const leafGeo = new THREE.BoxGeometry(0.62, 2.24, 0.08);
  const strapGeo = new THREE.BoxGeometry(0.56, 0.08, 0.11);
  const ringGeo = new THREE.TorusGeometry(0.065, 0.015, 8, 16);
  const pane = new THREE.MeshStandardMaterial({ color: 0x0a0d14, emissive: 0x3a2808, roughness: 0.2 });

  const HOUSE_FRAME_GROUPS = (0x0004 << 16) | 0xFFFF;
  const DOOR_LEAF_GROUPS = (0x0002 << 16) | (0xFFFF & ~0x0004);

  const BUILDING_NAMES = ['GARDEN SHED', 'PUMP HOUSE', 'CONTROL ROOM', 'MIRROR HOUSE', 'CCTV ROOM'];
  const makeBuildingSign = (label: string): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 112;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#241c15'; ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#6f5c41'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 500, 100);
    ctx.fillStyle = '#e5d9bc'; ctx.font = 'bold 46px Georgia';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 58);
    return new THREE.CanvasTexture(canvas);
  };

  const cctvLenses: Array<{ lensMat: THREE.MeshBasicMaterial; halo: THREE.Sprite; group: THREE.Group }> = [];
  let activeCctvIndex = -1;
  on('cctvAlert', ({ cameraIndex, active }) => {
    activeCctvIndex = active ? cameraIndex : -1;
    cctvLenses.forEach((entry, idx) => {
      const isAlert = active && idx === cameraIndex;
      entry.lensMat.color.setHex(isAlert ? 0xff1e1e : 0x263238);
      entry.halo.visible = isAlert;
    });
  });
  const redLensCanvas = document.createElement('canvas');
  redLensCanvas.width = redLensCanvas.height = 64;
  const rlg = redLensCanvas.getContext('2d')!;
  const rlGrad = rlg.createRadialGradient(32, 32, 0, 32, 32, 32);
  rlGrad.addColorStop(0, 'rgba(255,30,30,1)');
  rlGrad.addColorStop(0.45, 'rgba(255,20,20,0.45)');
  rlGrad.addColorStop(1, 'rgba(255,0,0,0)');
  rlg.fillStyle = rlGrad; rlg.fillRect(0, 0, 64, 64);
  const redLensTexture = new THREE.CanvasTexture(redLensCanvas);

  const mountCctvCamera = (cx: number, cy: number, cz: number, ry: number) => {
    const group = new THREE.Group();
    group.position.set(cx, cy, cz);
    group.rotation.y = ry;
    const camModel = loadSharedModel('cctv', 0.36);
    group.add(camModel);
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x263238, fog: false });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), lensMat);
    lens.position.set(0, 0.16, 0.24);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: redLensTexture, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.copy(lens.position);
    halo.scale.setScalar(0.85);
    halo.visible = false;
    group.add(lens, halo);
    scene.add(group);
    cctvLenses.push({ lensMat, halo, group });
  };

  // CCTV cameras on North and South gates (indices 0 & 1 match CCTV Room monitors)
  mountCctvCamera(2.35, 3.2, -P + 0.55, Math.PI * 0.12);
  mountCctvCamera(-2.35, 3.2, P - 0.55, Math.PI + Math.PI * 0.12);

  function house(x: number, z: number, w: number, d: number, wall: THREE.Material, style: number) {
    const h = 3, t = 0.25, side = (w - 1.4) / 2, front = z + d / 2;
    box(stone, x, 0.02, z, w + 0.35, 0.04, d + 0.35, true, HOUSE_FRAME_GROUPS);
    box(wood, x, 0.04, z, w - 0.45, 0.08, d - 0.45, true, HOUSE_FRAME_GROUPS);
    box(wood, x, 2.88, z, w - 0.35, 0.14, d - 0.35, false);
    box(wall, x, h / 2, z - d / 2, w, h, t);
    box(wall, x - w / 2, h / 2, z, t, h, d);
    box(wall, x + w / 2, h / 2, z, t, h, d);
    for (const s of [-1, 1]) {
      const wx = x + s * (0.7 + side / 2);
      box(wall, wx, h / 2, front, side, h, t, true, HOUSE_FRAME_GROUPS);
      ibox(stone, wx, 0.2, front, side + 0.1, 0.4, t + 0.15);
      ibox(pane, wx, 1.7, front + 0.14, 1, 0.9, 0.04);
      ibox(new THREE.MeshStandardMaterial({ color: 0x50606a, transparent: true, opacity: 0.28, roughness: 0.12 }), wx, 1.7, front + 0.17, 0.76, 0.68, 0.025);
      for (const y of [1.22, 1.7, 2.18]) ibox(wood, wx, y, front + 0.18, 1.14, 0.07, 0.07);
      for (const o of [-0.53, 0, 0.53]) ibox(wood, wx + o, 1.7, front + 0.18, 0.07, 1, 0.07);
      for (const cz of [z - d / 2, front]) ibox(stone, x + s * w / 2, h / 2, cz, 0.4, h, 0.4);
      ibox(stone, x + s * 0.8, 1.25, front, 0.2, 2.5, 0.4);
    }
    ibox(wall, x, 2.7, front, 1.4, 0.6, t, true, {}, HOUSE_FRAME_GROUPS);
    ibox(stone, x, 2.48, front + 0.06, 1.84, 0.2, 0.42);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.46),
      new THREE.MeshBasicMaterial({ map: makeBuildingSign(BUILDING_NAMES[style] ?? 'BUILDING') }),
    );
    signBoard.position.set(x, 2.86, front + 0.17);
    scene.add(signBoard);
    mountCctvCamera(x + 1.25, 2.68, front + 0.28, -0.18);
    for (const s of [-1, 1]) {
      const jambX = x + s * 0.76;
      ibox(stone, jambX, 1.24, front + 0.08, 0.16, 2.32, 0.34);
      ibox(wood, jambX, 2.48, front + 0.1, 0.2, 0.18, 0.38);
    }
    box(stone, x, 0.03, front + 0.12, 1.68, 0.06, 0.48, true, HOUSE_FRAME_GROUPS);

    const half = w / 2 + 0.4, angle = Math.atan(1.6 / half);
    const roofMat = style === 0 ? pbr(0x261a14, 0x5a3c2a, 'rust', 1, 0.85, 3, { seed: 45, weather: 0.9 }) : wood;
    for (const s of [-1, 1]) {
      box(roofMat, x + s * half / 2, h + 0.8, z, Math.hypot(half, 1.6), 0.2, d + 0.85, false).rotation.z = -s * angle;
      for (let row = 0; row < 5; row += 1) {
        const roofX = x + s * (0.6 + row * (half - 0.6) / 4);
        ibox(roofMat, roofX, h + 1.48 - row * 0.31, z, 0.52, 0.12, d + 0.82, false);
      }
      if (style === 0) {
        ibox(leaf, x + s * 1.1, h + 1.28, z + 0.6, 0.9, 0.06, 1.1, false, { rz: -s * angle });
      }
      const gutter = add(new THREE.CylinderGeometry(0.055, 0.055, d + 0.7, 8), iron, x + s * half, h + 0.02, z);
      gutter.rotation.x = Math.PI / 2;
      for (const dz of [-d / 2 - 0.25, d / 2 + 0.25]) {
        const downspout = add(new THREE.CylinderGeometry(0.035, 0.035, 2.55, 6), iron, x + s * half, 1.55, z + dz);
        downspout.castShadow = true;
      }
    }
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 1.55)]);
    const gable = new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false });
    for (const gz of [z - d / 2 - 0.1, front - 0.1]) add(gable, wall, x, h, gz);
    ibox(brick, x + w / 4, h + 1.5, z - d / 4, 0.5, 1.4, 0.5);

    const detail = pbr(0x201b15, 0x67513a, style === 3 ? 'rust' : 'wood', 1, 0.92, 2, { seed: 801 + style * 37, weather: 0.7 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x111820, roughness: 0.75, emissive: 0x10151a });
    if (style === 0) {
      // Shed: workbench against back wall, shelves flush on right wall, pots, cobwebs & floor leaves.
      box(wood, x - 0.4, 0.86, z - d / 2 + 0.52, 2.8, 0.14, 0.68);
      for (const dx of [-1.25, 1.25]) box(wood, x - 0.4 + dx, 0.43, z - d / 2 + 0.52, 0.12, 0.86, 0.56);
      const shelfX = x + w / 2 - 0.3;
      for (const y of [1.15, 1.75]) box(wood, shelfX, y, z - 0.8, 0.32, 0.08, 2.0);
      for (let i = 0; i < 3; i += 1) {
        const pot = add(new THREE.CylinderGeometry(0.18, 0.12, 0.26, 10), detail, shelfX, 1.32, z - 1.45 + i * 0.62);
        pot.castShadow = true;
      }
      const cobwebMat = new THREE.MeshBasicMaterial({ color: 0xa8a498, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
      for (const cx of [-1, 1]) {
        const web = new THREE.Mesh(new THREE.CircleGeometry(0.42, 3), cobwebMat);
        web.position.set(x + cx * (w / 2 - 0.42), 2.52, z - d / 2 + 0.16);
        web.rotation.z = cx > 0 ? Math.PI * 0.25 : Math.PI * 0.75;
        scene.add(web);
      }
      for (let i = 0; i < 6; i += 1) {
        ibox(leaf, x - 1.5 + (i % 3) * 1.1, 0.085, z - 0.2 + Math.floor(i / 3) * 0.8, 0.2, 0.015, 0.14, false, { ry: i * 1.1 });
      }
    } else if (style === 1) {
      // Pump house: tank along left wall, wet puddle sheen & clean back wall for the valve puzzle.
      const tank = add(new THREE.CylinderGeometry(0.58, 0.58, 1.8, 16), iron, x - w / 2 + 0.8, 0.98, z + 0.8);
      tank.castShadow = tank.receiveShadow = true;
      const floorPuddle = new THREE.Mesh(
        new THREE.CircleGeometry(1.4, 16),
        new THREE.MeshPhysicalMaterial({ color: 0x101c22, roughness: 0.08, metalness: 0.15, clearcoat: 0.9, transparent: true, opacity: 0.65 }),
      );
      floorPuddle.rotation.x = -Math.PI / 2;
      floorPuddle.position.set(x + 0.4, 0.086, z + 0.6);
      scene.add(floorPuddle);
    } else if (style === 2) {
      // Control room: keep the front wall completely clear for the breaker panel and wiring diagram.
      for (const cy of [2.1, 2.35]) {
        const conduit = add(new THREE.CylinderGeometry(0.03, 0.03, w - 1.0, 6), iron, x, cy, z - d / 2 + 0.16);
        conduit.rotation.z = Math.PI / 2;
      }
      const scorch = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), new THREE.MeshBasicMaterial({ color: 0x0b0908, transparent: true, opacity: 0.65 }));
      scorch.position.set(x - 0.05, 1.45, z - d / 2 + 0.17);
      scene.add(scorch);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.1), new THREE.MeshBasicMaterial({ color: 0xc9ecff }));
      tube.position.set(x, 2.75, z);
      scene.add(tube);
      box(iron, x + w / 2 - 0.42, 1.35, z - d / 2 + 0.22, 0.44, 1.6, 0.22);
      for (let i = 0; i < 4; i += 1) ibox(dark, x + w / 2 - 0.42, 0.85 + i * 0.3, z - d / 2 + 0.36, 0.2, 0.12, 0.04);
      // Small side desk moved away from the breaker wall.
      box(wood, x - w / 2 + 0.65, 0.78, z + 0.4, 0.72, 0.12, 1.8);
      for (const dz of [-0.7, 0.7]) box(wood, x - w / 2 + 0.65, 0.39, z + 0.4 + dz, 0.62, 0.78, 0.1);
    } else if (style === 3) {
      // Mirror house: dusty velvet curtains cleanly between the 6 mirror frames and cracked floor seams.
      const curtainMat = new THREE.MeshStandardMaterial({ color: 0x451216, roughness: 0.96 });
      for (let i = 0; i < 5; i += 1) {
        ibox(curtainMat, x - 3.4 + i * 1.7, 1.25, z - d / 2 + 0.44, 0.2, 2.32, 0.14);
      }
      for (let i = 0; i < 4; i += 1) ibox(iron, x - 1.3 + i * 0.65, 0.085, z + 0.65, 0.05, 0.012, 1.25, false, { rz: (i % 2 ? 1 : -1) * 0.025 });
    } else if (style === 4) {
      // CCTV room: corkboard with park photos/redacted memo, desk lamp, and tangled cable runs.
      const cork = box(detail, x - w / 2 + 0.16, 1.6, z, 0.06, 1.0, 1.5, false);
      cork.castShadow = false;
      for (let i = 0; i < 4; i += 1) {
        ibox(new THREE.MeshBasicMaterial({ color: i === 2 ? 0xd8c8a0 : 0x8f9499 }), x - w / 2 + 0.2, 1.45 + (i % 2) * 0.32, z - 0.4 + i * 0.26, 0.02, 0.22, 0.18, false);
      }
      for (let i = 0; i < 3; i += 1) {
        ibox(iron, x - 1.2 + i * 1.1, 0.65, z - 2.6, 0.04, 1.1, 0.04, false, { rz: (i - 1) * 0.22 });
      }
      const lampShade = add(new THREE.ConeGeometry(0.18, 0.16, 10), iron, x + 1.2, 1.3, z - 2.2);
      lampShade.castShadow = true;
    }

    const lightColor = style === 3 ? 0xb3261e : style === 2 ? 0xcfe8ff : 0xffcfa0;
    const interiorLight = new THREE.PointLight(lightColor, 0, 13, 1.6);
    interiorLight.position.set(x, 2.45, z);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 6),
      new THREE.MeshBasicMaterial({ color: lightColor }),
    );
    bulb.position.set(x, 2.58, z);
    scene.add(interiorLight, bulb);
    houseLights.push({ light: interiorLight, x, z, style, bulb });

    const leaves = [-1, 1].map(s => {
      const g = new THREE.Group();
      g.position.set(x + s * 0.7, 1.22, front);
      const panel = new THREE.Mesh(leafGeo, wood);
      panel.position.x = -s * 0.35;
      panel.castShadow = panel.receiveShadow = true;
      for (const y of [-0.75, 0, 0.75]) {
        const strap = new THREE.Mesh(strapGeo, iron);
        strap.position.y = y;
        panel.add(strap);
      }
      const ring = new THREE.Mesh(ringGeo, iron);
      ring.position.set(-s * 0.2, -0.1, 0.07);
      panel.add(ring);
      g.add(panel);
      scene.add(g);
      const body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x + s * 0.35, 1.22, front)
        .setAngularDamping(2.2)
        .setLinearDamping(2.2));
      physics.createCollider(
        RAPIER.ColliderDesc.cuboid(0.31, 1.12, 0.04)
          .setDensity(1.1)
          .setFriction(0.2)
          .setCollisionGroups(DOOR_LEAF_GROUPS),
        body,
      );
      const anchor = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x + s * 0.7, 1.22, front));
      const joint = physics.createImpulseJoint(
        RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: s * 0.35, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }),
        anchor, body, true,
      ) as RAPIER.RevoluteImpulseJoint;
      const lockedCctv = style === 4 && !cctvAccess;
      if (lockedCctv) joint.setLimits(0, 0);
      else joint.setLimits(s > 0 ? -1.65 : -0.05, s > 0 ? 0.05 : 1.65);
      joint.configureMotorPosition(0, lockedCctv ? 80 : 38, lockedCctv ? 12 : 8.5);
      return { group: g, body, joint, side: s, unlockedLimitsSet: !lockedCctv };
    });
    doors.push({ x, z: front, open: false, leaves, cctv: style === 4 });
  }
  const shedPaint = pbr(0x1e2c1b, 0x45583a, 'paint', 1, 0.94, 3, { tileM: 1.5, seed: 44, weather: 0.85 });
  const concreteWall = pbr(0x232729, 0x50585a, 'stone', 2, 0.92, 4, { tileM: 1.6, seed: 46, weather: 0.85 });
  CONFIG.houses.forEach(({ x, z, w, d }, i) => house(x, z, w, d, i === 0 ? shedPaint : i === 1 ? concreteWall : i === 2 ? brick : wood, i));

  // Real PBR-textured haunted wooden hiding wardrobes inside every house (flush against clear walls away from puzzles/doors).
  const wardrobeWood = pbr(0x1e130c, 0x4f3421, 'wood', 1, 0.88, 3.6, { tileM: 1.1, seed: 317, weather: 0.78, accent: 0.55 });
  const wardrobeDarkWood = pbr(0x140d09, 0x362418, 'wood', 1, 0.94, 4.0, { tileM: 1.0, seed: 353, weather: 0.82 });
  const wardrobeIron = pbr(0x121417, 0x423d38, 'rust', 1, 0.58, 2.5, { tileM: 0.8, seed: 389, weather: 0.75 });
  wardrobeIron.metalness = 0.78;
  const wardrobeInterior = new THREE.MeshStandardMaterial({ color: 0x050404, roughness: 0.98 });

  const wardrobeDoors: Array<{ left: THREE.Group; right: THREE.Group; open: boolean; angle: number }> = [];

  const buildHideWardrobe = (wx: number, wz: number, facingYaw: number) => {
    const group = new THREE.Group();
    group.position.set(wx, 0.08, wz);
    group.rotation.y = facingYaw; // Local +Z faces outward into the room

    const W = 1.08, H = 2.08, D = 0.72;
    const part = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      px: number,
      py: number,
      pz: number,
      rx = 0,
      ry = 0,
      rz = 0,
      parent: THREE.Object3D = group,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // Hollow outer carcass (no blocking slab behind slats so player can peek straight out!).
    part(new THREE.BoxGeometry(W, H, 0.05), wardrobeWood, 0, H / 2, -D / 2 + 0.025); // back panel
    part(new THREE.BoxGeometry(W - 0.1, H - 0.1, 0.02), wardrobeInterior, 0, H / 2, -D / 2 + 0.06); // dark inner back
    part(new THREE.BoxGeometry(0.05, H, D), wardrobeWood, -W / 2 + 0.025, H / 2, 0); // left side
    part(new THREE.BoxGeometry(0.05, H, D), wardrobeWood, W / 2 - 0.025, H / 2, 0); // right side
    part(new THREE.BoxGeometry(W, 0.06, D), wardrobeDarkWood, 0, 0.03, 0); // floor plinth
    part(new THREE.BoxGeometry(W, 0.06, D), wardrobeDarkWood, 0, H - 0.03, 0); // top deck
    part(new THREE.BoxGeometry(W + 0.1, 0.08, D + 0.08), wardrobeDarkWood, 0, H + 0.03, 0.02); // crown molding

    // Corner stiles
    for (const sx of [-1, 1]) {
      part(new THREE.BoxGeometry(0.06, H, 0.05), wardrobeDarkWood, sx * (W / 2 - 0.03), H / 2, D / 2 - 0.02);
    }

    // Two hinged slatted wooden wardrobe doors with brass/iron handles & hinges
    const makeDoor = (sx: -1 | 1) => {
      const hinge = new THREE.Group();
      hinge.position.set(sx * (W / 2 - 0.06), 0, D / 2 - 0.02);
      const leafW = W / 2 - 0.07;
      // Offset door panel inward from hinge axis toward center (x = 0)
      const cx = -sx * (leafW / 2);

      // Outer door frame rails (leave open space behind upper slats for peeking)
      part(new THREE.BoxGeometry(leafW, 0.09, 0.035), wardrobeWood, cx, 0.14, 0, 0, 0, 0, hinge);
      part(new THREE.BoxGeometry(leafW, 0.09, 0.035), wardrobeWood, cx, H - 0.14, 0, 0, 0, 0, hinge);
      part(new THREE.BoxGeometry(0.07, H - 0.2, 0.035), wardrobeWood, cx - leafW / 2 + 0.035, H / 2, 0, 0, 0, 0, hinge);
      part(new THREE.BoxGeometry(0.07, H - 0.2, 0.035), wardrobeWood, cx + leafW / 2 - 0.035, H / 2, 0, 0, 0, 0, hinge);
      // Lower solid recessed panel
      part(new THREE.BoxGeometry(leafW - 0.12, 0.72, 0.022), wardrobeDarkWood, cx, 0.56, -0.008, 0, 0, 0, hinge);
      // Upper louver slats with crisp wide see-through gaps so hiding inside peeks clearly out into the room.
      for (let i = 0; i < 6; i += 1) {
        part(new THREE.BoxGeometry(leafW - 0.12, 0.028, 0.02), wardrobeWood, cx, 1.06 + i * 0.145, 0, 0.08, 0, 0, hinge);
      }
      // Rusted iron handle & strap hinges
      part(new THREE.BoxGeometry(0.026, 0.18, 0.05), wardrobeIron, -sx * (leafW - 0.09), 1.05, 0.03, 0, 0, 0, hinge);
      for (const hy of [0.42, 1.62]) {
        part(new THREE.BoxGeometry(0.14, 0.04, 0.02), wardrobeIron, -sx * 0.07, hy, 0.022, 0, 0, 0, hinge);
      }
      group.add(hinge);
      return hinge;
    };

    const leftDoor = makeDoor(-1);
    const rightDoor = makeDoor(1);
    const doorEntry = { left: leftDoor, right: rightDoor, open: false, angle: 0 };
    wardrobeDoors.push(doorEntry);

    scene.add(group);

    // Hollow 3-wall physics colliders (back + left + right, OPEN front) so the player can step inside.
    const cos = Math.cos(facingYaw);
    const sin = Math.sin(facingYaw);
    const wallAt = (lx: number, lz: number, lw: number, ld: number) => {
      const worldX = wx + lx * cos + lz * sin;
      const worldZ = wz - lx * sin + lz * cos;
      const rotated = Math.abs(sin) > 0.7;
      solid(worldX, H / 2 + 0.08, worldZ, rotated ? ld : lw, H, rotated ? lw : ld);
    };
    wallAt(0, -D / 2 + 0.025, W, 0.06); // back wall
    wallAt(-W / 2 + 0.025, 0, 0.06, D); // left wall
    wallAt(W / 2 - 0.025, 0, 0.06, D); // right wall

    return (open: boolean) => { doorEntry.open = open; };
  };

  // Curated hiding spots inside ALL 5 houses (clear of every puzzle wall & doorway).
  // Player walks up, presses E to open doors, steps inside at (wx, wz), and shuts the doors behind them.
  const hideSpecs: Array<{ wx: number; wz: number; yaw: number; standX: number; standZ: number }> = [
    // House 0 — Garden Shed (right-front wall, facing -X)
    { wx: -29.55, wz: -24.45, yaw: -Math.PI / 2, standX: -30.55, standZ: -24.45 },
    // House 1 — Pump House (right-front wall, facing -X)
    { wx: 37.4, wz: -32.2, yaw: -Math.PI / 2, standX: 36.4, standZ: -32.2 },
    // House 2 — Control Room (right-front wall, facing -X)
    { wx: 34.9, wz: 31.8, yaw: -Math.PI / 2, standX: 33.9, standZ: 31.8 },
    // House 3 — Mirror House (right-front wall, facing -X + second spot on left wall, facing +X)
    { wx: -31.55, wz: 34.4, yaw: -Math.PI / 2, standX: -32.55, standZ: 34.4 },
    { wx: -40.45, wz: 30.8, yaw: Math.PI / 2, standX: -39.45, standZ: 30.8 },
    // House 4 — CCTV Room (right-front wall, facing -X)
    { wx: -10.55, wz: -46.2, yaw: -Math.PI / 2, standX: -11.55, standZ: -46.2 },
  ];

  const hideSpots: HideSpot[] = hideSpecs.map(s => {
    const setDoorOpen = buildHideWardrobe(s.wx, s.wz, s.yaw);
    return {
      x: s.standX,
      z: s.standZ,
      insideX: s.wx,
      insideZ: s.wz,
      facingYaw: s.yaw,
      setDoorOpen,
    };
  });

  // trees
  const trunks: InstanceTransform[] = [], limbs: InstanceTransform[] = [], crowns: InstanceTransform[] = [];
  const treePositions: Array<{ x: number; z: number }> = [];
  for (let tries = 0; trunks.length < 280 && tries < 5000; tries++) {
    const x = (Math.random() - 0.5) * (P * 2 - 3), z = (Math.random() - 0.5) * (P * 2 - 3);
    if (Math.abs(x) < 4.5 || Math.abs(z) < 4.5 || Math.hypot(x, z) < 14) continue;
    if (CONFIG.houses.some(house => Math.abs(x - house.x) < house.w / 2 + 5 && Math.abs(z - house.z) < house.d / 2 + 5)) continue;
    if (Math.abs(x - 14) < 4 && z < -33 && z > -52) continue; // tunnel area
    if (onPath(x, z, 2)) continue;
    treePositions.push({ x, z });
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

  // Imported bench models keep the existing positions and collision.
  for (const [index, [x, z]] of [[3, 10.2], [-3, -20], [30, 3], [-42, -3]].entries()) {
    solid(x, 0.5, z, 1.8, 0.1, 0.55);
    loadModel('/models/bench__park_-_14mb.glb', new THREE.Vector3(x, 0, z), 1.8, 1.1, index % 2 ? Math.PI : 0);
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
    if (i % 4 === 1) {
      mountCctvCamera(s * 2.8, 3.35, n, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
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
  let lampSortCooldown = 0;
  let nearIndices: number[] = [0, 1, 2, 3, 4];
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

  function update(
    dt: number,
    p: Vec3,
    use: boolean,
    entityPosition?: Vec3,
    enemyPositions: Vec3[] = [],
    onDoorCreak?: () => void,
  ): string {
    lampTime += dt;
    waterTime += dt;
    puddleMaterial.uniforms.uTime.value = waterTime;
    puddleMaterial.uniforms.uViewer.value.set(p.x, p.y + 1.65, p.z);
    rippleAges[0] += dt; rippleAges[1] += dt;
    lampSortCooldown -= dt;
    if (lampSortCooldown <= 0) {
      lampSortCooldown = 0.2;
      const order = lamps.map((q, idx) => ({ idx, d: (q.x - p.x) ** 2 + (q.z - p.z) ** 2 }));
      order.sort((a, b) => a.d - b.d);
      nearIndices = order.slice(0, lights.length).map(entry => entry.idx);
    }
    for (const entry of houseLights) {
      const distance = Math.hypot(entry.x - p.x, entry.z - p.z);
      const isControl = entry.style === 2;
      const roomLit = parkLightsOn || isControl;
      const base = roomLit && distance < 15 ? 8.5 * THREE.MathUtils.clamp(1 - (distance - 4) / 11, 0, 1) : 0;
      const flicker = (entry.style === 1 || entry.style === 2)
        ? (Math.sin(lampTime * 19 + entry.x) > 0.93 ? 0.35 : 0.92 + Math.sin(lampTime * 7) * 0.08)
        : 1;
      entry.light.intensity = base * flicker;
      if (entry.bulb) entry.bulb.visible = roomLit;
      if (entry.style === 0 && entry.bulb) {
        const sway = Math.sin(lampTime * 1.9) * 0.14;
        entry.light.position.x = entry.x + sway;
        entry.bulb.position.x = entry.x + sway;
      }
    }
    bulb.emissiveIntensity = parkLightsOn ? 3 : 0;
    if (activeCctvIndex >= 0 && cctvLenses[activeCctvIndex]) {
      const pulse = 0.72 + 0.38 * Math.sin(lampTime * 10);
      cctvLenses[activeCctvIndex].halo.scale.setScalar(0.85 * pulse);
    }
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
      halo.material.opacity = parkLightsOn ? 0.56 * flicker.strength : 0;
    });
    lights.forEach((l, i) => {
      const lampIndex = nearIndices[i] ?? 0;
      const lampPos = lamps[lampIndex];
      const flicker = lampFlickers[lampIndex];
      l.position.copy(lampPos);
      (puddleMaterial.uniforms.uLampPositions.value as THREE.Vector3[])[i].copy(lampPos);
      const pulse = 0.91 + Math.sin(lampTime * (2.1 + i * 0.17) + i * 2.7) * 0.035 + Math.sin(lampTime * 5.8 + i) * 0.018;
      l.intensity = parkLightsOn ? 16 * pulse * flicker.strength : 0;
      l.color.copy(lampWarm).lerp(lampCool, encounter * 0.42);
    });
    rippleOnEntry(p, 'player');
    if (entityPosition) rippleOnEntry(entityPosition, 'entity');
    const splashAttribute = splashGeometry.getAttribute('position') as THREE.BufferAttribute;
    let loudestSplash = 0;
    let splashDirty = false;
    for (let i = 0; i < splashCount; i += 1) {
      const drop = splashDrops[i];
      if (drop.life > 0) {
        splashDirty = true;
        drop.life -= dt;
        drop.vy -= 2.2 * dt;
        drop.x += drop.vx * dt; drop.y += drop.vy * dt; drop.z += drop.vz * dt;
        splashAttribute.setXYZ(i, drop.x, drop.y, drop.z);
        loudestSplash = Math.max(loudestSplash, drop.life);
      } else if (splashAttribute.getY(i) !== -50) {
        splashDirty = true;
        splashAttribute.setXYZ(i, 0, -50, 0);
      }
    }
    if (splashDirty) splashAttribute.needsUpdate = true;
    (splashes.material as THREE.PointsMaterial).opacity = Math.min(0.7, loudestSplash * 2.4);
    let text = '';
    for (const d of doors) {
      if (d.cctv && cctvAccess) {
        for (const leaf of d.leaves) {
          if (!leaf.unlockedLimitsSet) {
            leaf.unlockedLimitsSet = true;
            leaf.joint.setLimits(leaf.side > 0 ? -1.65 : -0.05, leaf.side > 0 ? 0.05 : 1.65);
          }
        }
      }
      const gap = Math.hypot(d.x - p.x, d.z - p.z);
      if (gap < 1.8) {
        if (d.cctv && !cctvAccess) {
          text = 'The CCTV room keypad is dark. Find the anomalous mirror first.';
        } else if (use) {
          d.open = !d.open;
          onDoorCreak?.();
          for (const leaf of d.leaves) {
            leaf.body.wakeUp();
            leaf.joint.configureMotorPosition(d.open ? -leaf.side * 1.55 : 0, 38, 8.5);
          }
          if (d.cctv && d.open && !cctvDoorOpened) {
            cctvDoorOpened = true;
            emit('cctvRoomOpened', { position: { x: d.x, y: 0, z: d.z } });
          }
        }
        if (!d.cctv || cctvAccess) text = d.open ? 'Press E to close the door' : 'Press E to open the door';
      }
      if (!d.open && (!d.cctv || cctvAccess) && enemyPositions.some(ep => Math.hypot(d.x - ep.x, d.z - ep.z) < 3.6)) {
        d.open = true;
        onDoorCreak?.();
        for (const leaf of d.leaves) {
          leaf.body.wakeUp();
          leaf.joint.configureMotorPosition(-leaf.side * 1.62, 52, 8.5);
        }
      }
      d.leaves.forEach(leaf => {
        const rotation = leaf.body.rotation();
        leaf.group.rotation.y = Math.atan2(2 * (rotation.w * rotation.y + rotation.x * rotation.z), 1 - 2 * (rotation.y * rotation.y + rotation.z * rotation.z));
      });
    }
    for (const w of wardrobeDoors) {
      const target = w.open ? 1.55 : 0;
      w.angle = THREE.MathUtils.damp(w.angle, target, 8.5, dt);
      w.left.rotation.y = -w.angle;
      w.right.rotation.y = w.angle;
    }
    for (const prop of dynamicProps) {
      if (prop.cooldown > 0) prop.cooldown = Math.max(0, prop.cooldown - dt);
      if (prop.body.isSleeping()) continue;
      const pos = prop.body.translation();
      const rot = prop.body.rotation();
      prop.mesh.position.set(pos.x, pos.y, pos.z);
      prop.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
      const vel = prop.body.linvel();
      const speed = Math.hypot(vel.x, vel.y, vel.z);
      const delta = speed - prop.lastSpeed;
      prop.lastSpeed = speed;
      if (delta > 1.2 && prop.cooldown <= 0) {
        prop.cooldown = 0.7;
        emit('playerNoise', {
          position: { x: pos.x, y: pos.y, z: pos.z },
          loudness: THREE.MathUtils.clamp(delta * 0.28, 0.3, 1.1),
        });
      }
    }
    return text;
  }
  const dynamicProps: Array<{ body: RAPIER.RigidBody; mesh: THREE.Mesh; lastSpeed: number; cooldown: number }> = [];
  const propSpots: Array<{ x: number; z: number; kind: 'crate' | 'can' | 'bottle' | 'pot' }> = [
    { x: 4.5, z: 11.2, kind: 'can' },
    { x: -2.2, z: -18.5, kind: 'bottle' },
    { x: -4.2, z: -19.5, kind: 'crate' },
    { x: 28.5, z: 3.4, kind: 'can' },
    { x: 31.2, z: 2.2, kind: 'pot' },
    { x: -40.5, z: -2.5, kind: 'bottle' },
    { x: -30.5, z: -22.2, kind: 'pot' },
    { x: -33.6, z: -22.4, kind: 'crate' },
    { x: 32.5, z: -29.8, kind: 'can' },
    { x: 35.6, z: -29.8, kind: 'bottle' },
    { x: 30.5, z: 34.2, kind: 'crate' },
    { x: 33.4, z: 34.2, kind: 'can' },
    { x: -34.5, z: 37.2, kind: 'pot' },
    { x: -37.5, z: 37.2, kind: 'bottle' },
    { x: -12.4, z: -43.8, kind: 'can' },
    { x: -15.6, z: -43.8, kind: 'crate' },
  ];
  const canMat = new THREE.MeshStandardMaterial({ color: 0x7e8388, metalness: 0.72, roughness: 0.35 });
  const bottleMat = new THREE.MeshStandardMaterial({ color: 0x2f5a3e, roughness: 0.22, transparent: true, opacity: 0.85 });
  const potMat = pbr(0x3a241a, 0x7a4b34, 'stone', 1, 0.94, 2, { seed: 911 });
  for (const spot of propSpots) {
    const isCrate = spot.kind === 'crate';
    const isPot = spot.kind === 'pot';
    const halfH = isCrate ? 0.22 : isPot ? 0.18 : 0.11;
    const body = physics.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spot.x, halfH + 0.02, spot.z)
        .setLinearDamping(0.35)
        .setAngularDamping(0.55),
    );
    const collider = isCrate
      ? RAPIER.ColliderDesc.cuboid(0.24, halfH, 0.24).setDensity(1.4).setFriction(0.8)
      : RAPIER.ColliderDesc.cylinder(halfH, isPot ? 0.14 : 0.065).setDensity(0.9).setFriction(0.75);
    physics.createCollider(collider, body);
    const geo = isCrate
      ? new THREE.BoxGeometry(0.48, 0.44, 0.48)
      : isPot
        ? new THREE.CylinderGeometry(0.16, 0.11, 0.36, 10)
        : new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8);
    const mesh = new THREE.Mesh(geo, isCrate ? wood : isPot ? potMat : spot.kind === 'bottle' ? bottleMat : canMat);
    mesh.position.set(spot.x, halfH + 0.02, spot.z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    dynamicProps.push({ body, mesh, lastSpeed: 0, cooldown: 0 });
  }
  addGroundDecor();
  for (const batch of boxBatches.values()) scatter(batch.geometry, batch.material, batch.items);

  return { hideSpots, treePositions, isCctvUnlocked: () => cctvAccess, update };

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
