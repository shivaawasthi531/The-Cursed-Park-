import * as THREE from 'three';

export interface DistanceCullerOptions {
  /** Maximum distance (meters) from player's POV to keep world geometry visible. */
  maxDistance: number;
  /** Tighter cutoff for small additive sprites (lamp halos, mist puffs). */
  spriteDistance?: number;
  /** Minimum player travel (meters) before recomputing visibility. */
  moveThreshold?: number;
  /** Re-scan scene children every N frames to catch lazily loaded GLB models. */
  rescanFrames?: number;
}

interface CullEntry {
  object: THREE.Object3D;
  cx: number;
  cz: number;
  radius: number;
  maxDist: number;
}

const BIG_GROUND_EXTENT = 100;

/**
 * Lightweight POV distance culler (zero texture/model changes, zero per-frame allocations).
 * Hides world meshes, InstancedMesh cells, and distant sprites outside the player's
 * minimal visibility radius so the GPU never renders the whole park at once.
 */
export function createDistanceCuller(scene: THREE.Scene, options: DistanceCullerOptions) {
  const maxDist = options.maxDistance;
  const spriteDist = options.spriteDistance ?? Math.min(28, maxDist * 0.72);
  const moveThresholdSq = (options.moveThreshold ?? 0.75) ** 2;
  const rescanFrames = options.rescanFrames ?? 90;

  const entries: CullEntry[] = [];
  const tracked = new Set<THREE.Object3D>();
  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();

  let lastX = Infinity;
  let lastZ = Infinity;
  let frameCounter = 0;
  let visibleCount = 0;
  let culledCount = 0;

  function shouldSkip(obj: THREE.Object3D): boolean {
    if (obj.userData?.noCull) return true;
    if (obj instanceof THREE.Light || obj instanceof THREE.Camera || obj instanceof THREE.Points) {
      return true;
    }
    return false;
  }

  function scanScene(): void {
    for (const child of scene.children) {
      if (tracked.has(child) || shouldSkip(child)) continue;
      if (child instanceof THREE.Group && child.children.length === 0) continue;

      if (child instanceof THREE.InstancedMesh) {
        if (!child.boundingSphere) child.computeBoundingSphere();
        if (!child.boundingSphere) continue;
        sphere.copy(child.boundingSphere).applyMatrix4(child.matrixWorld);
        if (sphere.radius > BIG_GROUND_EXTENT) {
          tracked.add(child);
          continue;
        }
        entries.push({
          object: child,
          cx: sphere.center.x,
          cz: sphere.center.z,
          radius: sphere.radius,
          maxDist,
        });
        tracked.add(child);
        continue;
      }

      if (child instanceof THREE.Sprite) {
        const pos = child.position;
        const r = Math.max(child.scale.x, child.scale.y) * 0.5;
        entries.push({
          object: child,
          cx: pos.x,
          cz: pos.z,
          radius: r,
          maxDist: spriteDist,
        });
        tracked.add(child);
        continue;
      }

      if (child instanceof THREE.Mesh) {
        child.updateMatrixWorld(true);
        box.setFromObject(child);
        if (box.isEmpty()) continue;
        box.getBoundingSphere(sphere);
        // Never cull the park ground plane or sky dome.
        if (sphere.radius > BIG_GROUND_EXTENT) {
          tracked.add(child);
          continue;
        }
        entries.push({
          object: child,
          cx: sphere.center.x,
          cz: sphere.center.z,
          radius: sphere.radius,
          maxDist,
        });
        tracked.add(child);
        continue;
      }
    }
  }

  function update(eye: THREE.Vector3): void {
    frameCounter += 1;
    const needsRescan = entries.length === 0 || frameCounter % rescanFrames === 0;
    if (needsRescan) scanScene();

    const dxMove = eye.x - lastX;
    const dzMove = eye.z - lastZ;
    if (!needsRescan && dxMove * dxMove + dzMove * dzMove < moveThresholdSq) {
      return;
    }

    lastX = eye.x;
    lastZ = eye.z;

    let vis = 0;
    let culled = 0;
    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      if (!e.object.parent) continue;
      const dx = e.cx - eye.x;
      const dz = e.cz - eye.z;
      const limit = e.maxDist + e.radius;
      const inside = dx * dx + dz * dz <= limit * limit;
      if (e.object.visible !== inside) e.object.visible = inside;
      if (inside) vis += 1;
      else culled += 1;
    }
    visibleCount = vis;
    culledCount = culled;
  }

  return {
    update,
    refresh() {
      scanScene();
      lastX = Infinity;
      lastZ = Infinity;
    },
    getStats() {
      return { visible: visibleCount, culled: culledCount, total: entries.length };
    },
  };
}
