import * as THREE from 'three';
import { CONFIG } from '../shared/config';

export interface InstanceTransform {
  m: THREE.Matrix4;
  color?: THREE.ColorRepresentation;
}

export interface ScatterOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
}

type ScatterItem = THREE.Matrix4 | InstanceTransform;

function itemMatrix(item: ScatterItem): THREE.Matrix4 {
  return item instanceof THREE.Matrix4 ? item : item.m;
}

function itemColor(item: ScatterItem): THREE.ColorRepresentation | undefined {
  return item instanceof THREE.Matrix4 ? undefined : item.color;
}

function coordinates(items: ScatterItem[]) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const item of items) {
    const e = itemMatrix(item).elements;
    minX = Math.min(minX, e[12]);
    maxX = Math.max(maxX, e[12]);
    minZ = Math.min(minZ, e[14]);
    maxZ = Math.max(maxZ, e[14]);
  }
  return { minX, maxX, minZ, maxZ };
}

function splitDense(items: ScatterItem[], limit: number): ScatterItem[][] {
  if (items.length <= limit) return [items];

  const bounds = coordinates(items);
  const axis = bounds.maxX - bounds.minX >= bounds.maxZ - bounds.minZ ? 12 : 14;
  const sorted = items.slice().sort((a, b) => itemMatrix(a).elements[axis] - itemMatrix(b).elements[axis]);
  const middle = Math.floor(sorted.length / 2);
  const left = sorted.slice(0, middle);
  const right = sorted.slice(middle);

  if (left.length === 0 || right.length === 0) {
    const chunks: ScatterItem[][] = [];
    for (let i = 0; i < items.length; i += limit) chunks.push(items.slice(i, i + limit));
    return chunks;
  }
  return [...splitDense(left, limit), ...splitDense(right, limit)];
}

export function createScatter(scene: THREE.Scene) {
  function scatter(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    list: Array<THREE.Matrix4 | InstanceTransform>,
    options: ScatterOptions = {},
  ): void {
    const size = Math.max(1, CONFIG.instanceCell);
    const limit = Math.max(1, Math.floor(CONFIG.instanceMaxPerCell));
    const cells = new Map<string, ScatterItem[]>();
    for (const item of list) {
      const e = itemMatrix(item).elements;
      const key = `${Math.floor(e[12] / size)},${Math.floor(e[14] / size)}`;
      let cell = cells.get(key);
      if (!cell) cells.set(key, cell = []);
      cell.push(item);
    }

    for (const items of cells.values()) {
      for (const batch of splitDense(items, limit)) {
        const mesh = new THREE.InstancedMesh(geometry, material, batch.length);
        for (let i = 0; i < batch.length; i++) {
          mesh.setMatrixAt(i, itemMatrix(batch[i]));
          const color = itemColor(batch[i]);
          if (color !== undefined) mesh.setColorAt(i, new THREE.Color(color));
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = options.castShadow ?? true;
        mesh.receiveShadow = options.receiveShadow ?? true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        mesh.computeBoundingBox();
        mesh.computeBoundingSphere();
        scene.add(mesh);
      }
    }
  }

  function atS(
    x: number, y: number, z: number,
    sx = 1, sy = sx, sz = sx,
    rx = 0, ry = 0, rz = 0,
  ): THREE.Matrix4 {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    );
  }

  const at = (x: number, y: number, z: number, scale = 1, ry = 0, rz = 0) =>
    atS(x, y, z, scale, scale, scale, 0, ry, rz);

  return { scatter, at, atS };
}

export function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function tint(random: () => number, spread = 0.08): THREE.Color {
  const color = 0.88 + random() * spread * 2;
  return new THREE.Color(color, 0.88 + random() * spread * 2, 0.88 + random() * spread * 2);
}

export function applyBoxUvScale(geometry: THREE.BufferGeometry, material: THREE.Material): void {
  const tileM = material.userData.tileM;
  const map = (material as THREE.MeshStandardMaterial).map;
  if (typeof tileM !== 'number' || tileM <= 0 || !map) return;

  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  if (!position || !uv || geometry.groups.length < 6) return;

  for (const group of geometry.groups) {
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const end = group.start + group.count;
    for (let i = group.start; i < end; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      minU = Math.min(minU, uv.getX(i)); maxU = Math.max(maxU, uv.getX(i));
      minV = Math.min(minV, uv.getY(i)); maxV = Math.max(maxV, uv.getY(i));
    }
    const faceWidth = Math.max(maxX - minX, maxY - minY, maxZ - minZ);
    const faceHeight = [maxX - minX, maxY - minY, maxZ - minZ]
      .filter(value => value < faceWidth - 1e-6)
      .sort((a, b) => b - a)[0] ?? faceWidth;
    const repeatX = Math.max(1e-6, Math.abs(map.repeat.x));
    const repeatY = Math.max(1e-6, Math.abs(map.repeat.y));
    const scaleU = faceWidth / (tileM * repeatX);
    const scaleV = faceHeight / (tileM * repeatY);
    for (let i = group.start; i < end; i++) {
      uv.setXY(
        i,
        (uv.getX(i) - minU) * scaleU,
        (uv.getY(i) - minV) * scaleV,
      );
    }
  }
  uv.needsUpdate = true;
}
