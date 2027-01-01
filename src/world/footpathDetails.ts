import * as THREE from 'three';
import { CONFIG } from '../shared/config';
import { SIDE_PATHS } from './path';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a tileable 512x512 procedural PBR cracked-stone texture set
 * (albedo + normalMap + roughnessMap) with deep branching fracture lines,
 * chipped speckles, damp grime, and subtle moss staining.
 */
function createCrackedStonePbr(seed = 407): THREE.MeshStandardMaterial {
  const size = 512;
  const rand = mulberry32(seed);

  const height = new Float32Array(size * size);

  // Low/mid/high frequency mottled stone base
  const makeGrid = (cells: number) => {
    const g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i += 1) g[i] = rand();
    return g;
  };
  const sampleGrid = (g: Float32Array, cells: number, u: number, v: number) => {
    const x = u * cells;
    const y = v * cells;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const at = (cx: number, cy: number) => g[((cy % cells) + cells) % cells * cells + ((cx % cells) + cells) % cells];
    const a = at(ix, iy);
    const b = at(ix + 1, iy);
    const c = at(ix, iy + 1);
    const d = at(ix + 1, iy + 1);
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  };

  const g1 = makeGrid(6);
  const g2 = makeGrid(14);
  const g3 = makeGrid(32);
  const g4 = makeGrid(64);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const n =
        sampleGrid(g1, 6, u, v) * 0.44 +
        sampleGrid(g2, 14, u, v) * 0.28 +
        sampleGrid(g3, 32, u, v) * 0.18 +
        sampleGrid(g4, 64, u, v) * 0.10;
      height[y * size + x] = n;
    }
  }

  // Etch deep branching jagged cracks onto a separate mask canvas, then carve into height map.
  const crackCanvas = document.createElement('canvas');
  crackCanvas.width = crackCanvas.height = size;
  const cCtx = crackCanvas.getContext('2d')!;
  cCtx.fillStyle = '#000';
  cCtx.fillRect(0, 0, size, size);
  cCtx.lineCap = 'round';
  cCtx.lineJoin = 'round';

  const drawCrack = (
    sx: number,
    sy: number,
    angle: number,
    steps: number,
    stepLen: number,
    width: number,
    depth: number,
    branchAllowed: boolean,
  ) => {
    let x = sx;
    let y = sy;
    let a = angle;
    for (let i = 0; i < steps; i += 1) {
      const nx = x + Math.cos(a) * stepLen;
      const ny = y + Math.sin(a) * stepLen;
      const w = Math.max(0.8, width * (1 - (i / steps) * 0.65));
      const shade = Math.round(Math.min(255, depth * (1 - (i / steps) * 0.35)));
      // Soft dark bevel around crack
      cCtx.strokeStyle = `rgba(${shade},${shade},${shade},0.42)`;
      cCtx.lineWidth = w * 2.2;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(nx, ny);
      cCtx.stroke();
      // Sharp inner fracture
      cCtx.strokeStyle = `rgb(${shade},${shade},${shade})`;
      cCtx.lineWidth = w;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(nx, ny);
      cCtx.stroke();

      if (branchAllowed && i > 2 && i < steps - 3 && rand() < 0.24) {
        const side = rand() < 0.5 ? -1 : 1;
        drawCrack(nx, ny, a + side * (0.45 + rand() * 0.7), Math.max(4, Math.floor(steps * 0.52)), stepLen * 0.85, w * 0.72, depth * 0.85, false);
      }
      x = nx;
      y = ny;
      a += (rand() - 0.5) * 0.9;
    }
  };

  for (let i = 0; i < 20; i += 1) {
    drawCrack(rand() * size, rand() * size, rand() * Math.PI * 2, 10 + Math.floor(rand() * 14), 10 + rand() * 9, 2.2 + rand() * 2.2, 235, true);
  }
  // Fine hairline micro-cracks
  for (let i = 0; i < 36; i += 1) {
    drawCrack(rand() * size, rand() * size, rand() * Math.PI * 2, 5 + Math.floor(rand() * 8), 6 + rand() * 5, 1.0 + rand() * 0.8, 150, false);
  }

  const crackData = cCtx.getImageData(0, 0, size, size).data;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const albedoImg = aCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const roughImg = rCtx.createImageData(size, size);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const normalImg = nCtx.createImageData(size, size);

  const finalHeight = new Float32Array(size * size);

  for (let i = 0; i < size * size; i += 1) {
    const p = i * 4;
    const crack = crackData[p] / 255;
    const base = height[i];
    const h = Math.max(0, base - crack * 0.72);
    finalHeight[i] = h;

    // Weathered grey/slate stone with damp patches & subtle moss tint
    const moss = Math.max(0, (sampleGrid(g2, 14, ((i % size) / size) + 0.37, Math.floor(i / size) / size + 0.19) - 0.58) * 1.8);
    const chip = (base > 0.78 ? 16 : 0);
    const darkCrack = 1 - crack * 0.84;

    let r = (74 + base * 58 + chip - moss * 14) * darkCrack;
    let g = (72 + base * 56 + chip + moss * 18) * darkCrack;
    let b = (68 + base * 50 + chip - moss * 16) * darkCrack;

    albedoImg.data[p] = Math.max(0, Math.min(255, r));
    albedoImg.data[p + 1] = Math.max(0, Math.min(255, g));
    albedoImg.data[p + 2] = Math.max(0, Math.min(255, b));
    albedoImg.data[p + 3] = 255;

    // Cracks & mossy spots are rougher; exposed damp stone ridges slightly shinier
    const rough = Math.max(92, Math.min(252, Math.round(188 + crack * 62 + moss * 34 - base * 54)));
    roughImg.data[p] = roughImg.data[p + 1] = roughImg.data[p + 2] = rough;
    roughImg.data[p + 3] = 255;
  }

  // Sobel-style tangent-space normal map from carved final height
  const strength = 5.2;
  const hAt = (x: number, y: number) => finalHeight[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (hAt(x + 1, y) - hAt(x - 1, y)) * strength;
      const dy = (hAt(x, y + 1) - hAt(x, y - 1)) * strength;
      const dz = 1;
      const len = Math.hypot(dx, dy, dz);
      const p = (y * size + x) * 4;
      normalImg.data[p] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normalImg.data[p + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normalImg.data[p + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      normalImg.data[p + 3] = 255;
    }
  }

  aCtx.putImageData(albedoImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);
  nCtx.putImageData(normalImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  const mat = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    roughnessMap,
    roughness: 0.88,
    metalness: 0.04,
  });
  mat.normalScale.set(1.65, 1.65);
  return mat;
}

/**
 * Generates irregular, slightly chipped faceted border-stone geometry
 * with a flat resting bottom so stones sit firmly along path edges.
 */
function createIrregularStoneGeo(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const geo = new THREE.DodecahedronGeometry(0.18, 1);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  // Flatten slightly vertically & give chipped asymmetrical stone proportions
  const sx = 1.05 + rand() * 0.35;
  const sy = 0.52 + rand() * 0.16;
  const sz = 0.78 + rand() * 0.25;

  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 13.7 + seed) * 0.08 +
      Math.cos(v.y * 17.3 - seed * 0.7) * 0.06 +
      Math.sin(v.z * 11.9 + seed * 1.3) * 0.09;
    v.x *= sx * (1 + n);
    v.y *= sy * (1 + n * 0.6);
    v.z *= sz * (1 + n);
    // Flatten underside so it embeds nicely into ground
    if (v.y < -0.04) v.y = -0.04 + (v.y + 0.04) * 0.25;
    // Slight chisel flatness on top face
    if (v.y > 0.075) v.y = 0.075 + (v.y - 0.075) * 0.55;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates realistic dark dried-crimson blood stain decal textures:
 * - variant 0: kill pool with directional arterial splatter & tiny droplets
 * - variant 1: smeared drag mark trail (like a body dragged across cobbles)
 * - variant 2: scattered smaller spatters / footprints
 */
function createBloodDecalTexture(variant: 0 | 1 | 2, seed: number): THREE.CanvasTexture {
  const size = 512;
  const rand = mulberry32(seed);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const drawBlob = (cx: number, cy: number, rx: number, ry: number, alpha: number, dark: boolean) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rand() * Math.PI * 2);
    const grad = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * 0.12, 0, 0, Math.max(rx, ry));
    if (dark) {
      grad.addColorStop(0, `rgba(28, 2, 4, ${alpha})`);
      grad.addColorStop(0.58, `rgba(68, 6, 9, ${alpha * 0.92})`);
      grad.addColorStop(0.88, `rgba(92, 10, 13, ${alpha * 0.52})`);
      grad.addColorStop(1, 'rgba(92, 10, 13, 0)');
    } else {
      grad.addColorStop(0, `rgba(72, 6, 9, ${alpha})`);
      grad.addColorStop(0.68, `rgba(104, 12, 16, ${alpha * 0.72})`);
      grad.addColorStop(1, 'rgba(104, 12, 16, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    const lobes = 18;
    for (let i = 0; i <= lobes; i += 1) {
      const a = (i / lobes) * Math.PI * 2;
      const wobble = 0.76 + 0.34 * Math.sin(a * 3 + seed) * Math.cos(a * 5 + cx * 0.03) + (rand() - 0.5) * 0.16;
      const px = Math.cos(a) * rx * wobble;
      const py = Math.sin(a) * ry * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  if (variant === 0) {
    // Central dark coagulated kill pool
    drawBlob(256, 256, 98, 82, 0.92, true);
    drawBlob(232, 240, 62, 54, 0.85, true);
    drawBlob(294, 278, 52, 44, 0.78, false);
    // Outward arterial splatter streaks
    for (let i = 0; i < 38; i += 1) {
      const a = rand() * Math.PI * 2;
      const dist = 70 + rand() * 145;
      const sx = 256 + Math.cos(a) * (42 + rand() * 35);
      const sy = 256 + Math.sin(a) * (42 + rand() * 35);
      const ex = 256 + Math.cos(a) * dist;
      const ey = 256 + Math.sin(a) * dist;
      ctx.strokeStyle = `rgba(${56 + Math.floor(rand() * 38)}, 5, 8, ${0.42 + rand() * 0.42})`;
      ctx.lineWidth = 1.5 + rand() * 5.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      drawBlob(ex, ey, 4 + rand() * 9, 4 + rand() * 8, 0.7 + rand() * 0.25, rand() < 0.4);
    }
    // Fine flung droplets
    for (let i = 0; i < 65; i += 1) {
      const a = rand() * Math.PI * 2;
      const d = 80 + rand() * 165;
      drawBlob(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 2 + rand() * 5, 2 + rand() * 5, 0.55 + rand() * 0.35, rand() < 0.5);
    }
  } else if (variant === 1) {
    // Dragged smear streaks running vertically
    for (let s = 0; s < 5; s += 1) {
      const xBase = 175 + s * 38 + (rand() - 0.5) * 18;
      const alphaBase = 0.38 + rand() * 0.38;
      for (let i = 0; i < 22; i += 1) {
        const t = i / 21;
        const y = 42 + t * 428;
        const x = xBase + Math.sin(t * 7 + s) * 14 + (rand() - 0.5) * 10;
        const r = (1 - t * 0.42) * (14 + rand() * 16);
        drawBlob(x, y, r * 0.85, r * 1.45, alphaBase * (1 - t * 0.35), rand() < 0.65);
      }
    }
    // Scattered drips beside drag trail
    for (let i = 0; i < 42; i += 1) {
      drawBlob(120 + rand() * 270, 35 + rand() * 440, 3 + rand() * 8, 3 + rand() * 10, 0.5 + rand() * 0.38, rand() < 0.45);
    }
  } else {
    // Smaller spatter / handprint / trailing drops
    for (let i = 0; i < 6; i += 1) {
      const cx = 130 + rand() * 250;
      const cy = 90 + rand() * 330;
      drawBlob(cx, cy, 18 + rand() * 26, 14 + rand() * 22, 0.65 + rand() * 0.28, rand() < 0.6);
    }
    for (let i = 0; i < 55; i += 1) {
      drawBlob(90 + rand() * 332, 60 + rand() * 392, 2 + rand() * 6, 2 + rand() * 6, 0.45 + rand() * 0.4, rand() < 0.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Adds cracked PBR stone borders along all footpaths and realistic dried blood
 * stains across the cobblestone surface.
 */
export function createFootpathDetails(scene: THREE.Scene): void {
  const P = CONFIG.park;
  const rand = mulberry32(918273);

  // --- 1. Cracked PBR border stones along main & side footpaths ---
  const stoneMat = createCrackedStonePbr(407);
  const stoneGeos = [
    createIrregularStoneGeo(11),
    createIrregularStoneGeo(29),
    createIrregularStoneGeo(53),
  ];

  // Track whether a candidate border point falls inside an intersecting path or house door.
  const isInsidePathInterior = (x: number, z: number): boolean => {
    // Main E–W & N–S paths (width ~4.0 -> interior half-width 1.92)
    if (Math.abs(x) < 1.92 && Math.abs(z) < P) return true;
    if (Math.abs(z) < 1.92 && Math.abs(x) < P) return true;
    // Side paths (width ~2.4 -> interior half-width 1.12)
    for (const s of SIDE_PATHS) {
      if (Math.abs(x - s.x) < s.w / 2 - 0.08 && Math.abs(z - s.z) < s.d / 2 - 0.08) return true;
    }
    return false;
  };

  const isInsideHouse = (x: number, z: number): boolean => {
    for (const h of CONFIG.houses) {
      if (Math.abs(x - h.x) < h.w / 2 + 0.35 && Math.abs(z - h.z) < h.d / 2 + 0.35) return true;
    }
    return false;
  };

  const buckets: Array<Array<{ matrix: THREE.Matrix4; color: THREE.Color }>> = [[], [], []];
  const dummy = new THREE.Object3D();

  const pushStone = (x: number, z: number, alongYaw: number) => {
    if (isInsidePathInterior(x, z) || isInsideHouse(x, z)) return;
    if (Math.abs(x) > P - 1.2 || Math.abs(z) > P - 1.2) return;

    const variant = Math.floor(rand() * stoneGeos.length);
    const sx = 0.8 + rand() * 0.58;
    const sy = 0.82 + rand() * 0.55;
    const sz = 0.8 + rand() * 0.52;
    const jitter = (rand() - 0.5) * 0.09;

    dummy.position.set(x + jitter, 0.042, z + (rand() - 0.5) * 0.09);
    dummy.rotation.set(
      (rand() - 0.5) * 0.14,
      alongYaw + (rand() - 0.5) * 0.55,
      (rand() - 0.5) * 0.14,
    );
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();

    const tone = 0.68 + rand() * 0.44;
    const color = new THREE.Color(
      tone * (0.95 + rand() * 0.08),
      tone * (0.94 + rand() * 0.07),
      tone * (0.92 + rand() * 0.08),
    );
    buckets[variant].push({ matrix: dummy.matrix.clone(), color });
  };

  // Deduplicate close border stones so corners stay neat
  const seen = new Set<string>();
  const tryStone = (x: number, z: number, yaw: number) => {
    const key = `${Math.round(x * 3)},${Math.round(z * 3)}`;
    if (seen.has(key)) return;
    seen.add(key);
    pushStone(x, z, yaw);
  };

  // Main N–S path borders (x = ±2.06)
  for (let z = -P + 2.5; z <= P - 2.5; z += 0.46) {
    if (Math.abs(z) < 2.15) continue;
    tryStone(-2.06, z + (rand() - 0.5) * 0.08, Math.PI / 2);
    tryStone(2.06, z + (rand() - 0.5) * 0.08, Math.PI / 2);
  }
  // Main E–W path borders (z = ±2.06)
  for (let x = -P + 2.5; x <= P - 2.5; x += 0.46) {
    if (Math.abs(x) < 2.15) continue;
    tryStone(x + (rand() - 0.5) * 0.08, -2.06, 0);
    tryStone(x + (rand() - 0.5) * 0.08, 2.06, 0);
  }
  // Side path borders leading to every house
  for (const s of SIDE_PATHS) {
    const alongX = s.w >= s.d;
    const halfLen = (alongX ? s.w : s.d) / 2;
    const offset = (alongX ? s.d : s.w) / 2 + 0.08;
    for (let t = -halfLen + 0.25; t <= halfLen - 0.25; t += 0.48) {
      if (alongX) {
        tryStone(s.x + t, s.z - offset, 0);
        tryStone(s.x + t, s.z + offset, 0);
      } else {
        tryStone(s.x - offset, s.z + t, Math.PI / 2);
        tryStone(s.x + offset, s.z + t, Math.PI / 2);
      }
    }
  }

  // Create one InstancedMesh per irregular stone geometry variant
  stoneGeos.forEach((geo, idx) => {
    const list = buckets[idx];
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo, stoneMat, list.length);
    list.forEach((entry, i) => {
      mesh.setMatrixAt(i, entry.matrix);
      mesh.setColorAt(i, entry.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
  });

  // --- 2. Realistic dried & damp blood stains on the footpaths ---
  const bloodMats = ([0, 1, 2] as const).map(variant => new THREE.MeshStandardMaterial({
    map: createBloodDecalTexture(variant, 700 + variant * 131),
    transparent: true,
    opacity: variant === 0 ? 0.92 : 0.86,
    roughness: variant === 0 ? 0.22 : 0.34, // slightly damp sheen catches the flashlight beam
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));

  const decalGeo = new THREE.PlaneGeometry(1, 1);
  decalGeo.rotateX(-Math.PI / 2);

  // Curated grisly trail along spawn path, crossroads, and dark house approaches.
  const bloodPlacements: Array<{ x: number; z: number; sx: number; sz: number; ry: number; v: 0 | 1 | 2 }> = [
    // Right ahead of spawn (player discovers it quickly with flashlight)
    { x: 0.35, z: 3.4, sx: 2.35, sz: 2.55, ry: 0.4, v: 0 },
    { x: 0.1, z: 0.9, sx: 1.65, sz: 3.1, ry: 0.18, v: 1 },
    { x: -0.45, z: -2.2, sx: 1.75, sz: 1.9, ry: 1.2, v: 2 },
    // Drag trail continuing north toward CCTV / dark woods
    { x: 0.25, z: -6.5, sx: 1.4, sz: 2.9, ry: -0.1, v: 1 },
    { x: -0.6, z: -13.5, sx: 2.1, sz: 2.2, ry: 2.4, v: 0 },
    { x: 0.5, z: -18.0, sx: 1.45, sz: 2.1, ry: 0.8, v: 2 },
    // East path leading toward Pump House / Control Room
    { x: 7.2, z: 0.2, sx: 2.2, sz: 2.35, ry: 1.7, v: 0 },
    { x: 11.4, z: -0.3, sx: 1.5, sz: 2.9, ry: 1.52, v: 1 },
    { x: 18.5, z: 0.55, sx: 1.6, sz: 1.7, ry: 2.8, v: 2 },
    // West path leading toward Garden Shed / Mirror House
    { x: -8.6, z: -0.15, sx: 2.1, sz: 2.2, ry: 0.9, v: 0 },
    { x: -12.8, z: 0.35, sx: 1.45, sz: 2.85, ry: 1.62, v: 1 },
    // South path toward Exit Gate
    { x: -0.3, z: 18.5, sx: 2.0, sz: 2.2, ry: -0.6, v: 0 },
    { x: 0.4, z: 24.0, sx: 1.5, sz: 2.6, ry: 0.08, v: 1 },
    { x: -0.2, z: 42.0, sx: 1.85, sz: 1.95, ry: 1.9, v: 2 },
    // Near the side-path junction outside Garden Shed & Pump House
    { x: -32, z: -20.6, sx: 1.95, sz: 2.1, ry: 0.3, v: 0 },
    { x: 34, z: -28.2, sx: 1.8, sz: 2.0, ry: -1.1, v: 2 },
    { x: 32, z: 36.2, sx: 1.7, sz: 2.2, ry: 0.7, v: 1 },
  ];

  // Top of fallback cobblestone footpath slab is y = 0.01 + 0.04 = 0.05.
  for (const d of bloodPlacements) {
    const decal = new THREE.Mesh(decalGeo, bloodMats[d.v]);
    decal.position.set(d.x, 0.056, d.z);
    decal.rotation.y = d.ry;
    decal.scale.set(d.sx, 1, d.sz);
    decal.receiveShadow = true;
    decal.renderOrder = 1;
    scene.add(decal);
  }
}
