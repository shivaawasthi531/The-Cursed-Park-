import * as THREE from 'three';
import { emit, on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from '../world/textures';

export interface MirrorHouseOptions {
  /** Number of mirrors in the room (default: 4). */
  mirrorCount?: number;
  /** Index of the anomalous reflection. Randomized if omitted. */
  anomalyIndex?: number;
  /** Start unlocked for isolated tests (default: false until controlRoom emits `power`). */
  initiallyPowered?: boolean;
  /** Subscribe to `puzzleSolved` (`reward: 'power'`) on shared event bus (default: true). */
  subscribeToEvents?: boolean;
  /** Optional emitters for isolated tests. */
  emitSolved?: () => void;
  emitNoise?: (position: Vec3, loudness: number) => void;
}

export interface MirrorInteractResult {
  outcome: 'locked' | 'wrong' | 'solved' | 'already-solved';
  message: string;
}

/**
 * Pure Mirror House puzzle: "Find the reflection that behaves differently."
 *
 * - Locked until Control Room restores power (`puzzleSolved` with `{ reward: 'power' }`).
 * - Normal reflections mirror player X motion accurately.
 * - The anomaly reflection moves in the OPPOSITE direction with a subtle sway.
 * - Interacting with the anomaly emits `puzzleSolved` (`{ reward: 'masterKey' }`)
 *   for M1's `src/player/inventory.ts` to pick up.
 */
export class MirrorHousePuzzle {
  readonly mirrorCount: number;
  readonly anomalyIndex: number;

  private powered: boolean;
  private solved = false;
  private readonly emitSolved: () => void;
  private readonly emitNoise: (position: Vec3, loudness: number) => void;

  constructor(options: MirrorHouseOptions = {}) {
    this.mirrorCount = options.mirrorCount ?? 4;
    this.anomalyIndex =
      options.anomalyIndex !== undefined
        ? options.anomalyIndex % this.mirrorCount
        : Math.floor(Math.random() * this.mirrorCount);
    this.powered = options.initiallyPowered ?? false;
    this.emitSolved = options.emitSolved ?? (() => emit('puzzleSolved', { reward: 'masterKey' }));
    this.emitNoise = options.emitNoise ?? ((position, loudness) => emit('playerNoise', { position, loudness }));

    if (options.subscribeToEvents !== false) {
      on('puzzleSolved', ({ reward }) => {
        if (reward === 'power') this.unlock();
      });
    }
  }

  isPowered(): boolean {
    return this.powered;
  }

  isSolved(): boolean {
    return this.solved;
  }

  unlock(): void {
    this.powered = true;
  }

  /**
   * Compute horizontal silhouette offset inside mirror `index` relative to player.
   * The anomaly mirror moves inverted + slightly jittered so attentive players spot it.
   */
  getReflectionOffsetX(index: number, playerX: number, mirrorWorldX: number, elapsed: number): number {
    const relative = Math.max(-0.55, Math.min(0.55, (playerX - mirrorWorldX) * 0.45));
    if (index === this.anomalyIndex) {
      return -relative + Math.sin(elapsed * 3.8) * 0.08;
    }
    return relative;
  }

  interact(index: number, mirrorWorldPos: Vec3 = { x: -36, y: 1.2, z: 29.2 }): MirrorInteractResult {
    if (this.solved) {
      return { outcome: 'already-solved', message: 'You already have the Master Key' };
    }
    if (!this.powered) {
      return {
        outcome: 'locked',
        message: 'The mirrors are dark — restore power in the Control Room first',
      };
    }
    if (index !== this.anomalyIndex) {
      this.emitNoise({ ...mirrorWorldPos }, 0.65);
      return {
        outcome: 'wrong',
        message: 'That reflection mimics you normally... (tapped glass made noise)',
      };
    }
    this.solved = true;
    this.emitSolved();
    return {
      outcome: 'solved',
      message: 'The wrong reflection shattered — Master Key obtained!',
    };
  }
}

/**
 * 3D Mirror House placed inside house site[3] of `src/world/map.ts`
 * (center: x=-36, z=32, width=10, depth=8, front door at z=36, hide locker at x=-34.4, z=28.7).
 */
export function createMirrorHouse(scene: THREE.Scene, options: MirrorHouseOptions = {}) {
  const puzzle = new MirrorHousePuzzle(options);

  // Spaced inside back wall, leaving clear space around hide locker at x=-34.4, z=28.7.
  const xs = [-40.0, -38.3, -36.6, -32.4];
  const mirrorZ = 28.45;

  const frameMat = pbr(0x21170f, 0x60442f, 'wood', 2, 0.96, 2.2, { seed: 719, weather: 0.78 });
  const mirrors = xs.map((x, idx) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.35, 0.14), frameMat);
    frame.position.set(x, 1.25, mirrorZ);
    scene.add(frame);

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      emissive: 0x050911,
      roughness: 0.42,
      metalness: 0.48,
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 2.1), glassMat);
    glass.position.set(x, 1.25, mirrorZ + 0.08);
    scene.add(glass);

    // Stylized reflection silhouette inside the mirror frame.
    const figMat = new THREE.MeshBasicMaterial({
      color: idx === puzzle.anomalyIndex ? 0x7dd3fc : 0x67e8f9,
      transparent: true,
      opacity: 0,
    });
    const figure = new THREE.Group();
    figure.position.set(x, 0.9, mirrorZ + 0.11);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.7, 4, 8), figMat);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), figMat);
    head.position.y = 0.62;
    figure.add(body, head);
    scene.add(figure);

    return { x, glassMat, figMat, figure, head };
  });

  let elapsed = 0;
  let feedbackText = '';
  let feedbackTimer = 0;

  const interact = (p: Vec3, use: boolean): string => {
    if (feedbackTimer > 0) return feedbackText;
    if (puzzle.isSolved()) return '';

    const idx = mirrors.findIndex(m => Math.hypot(m.x - p.x, mirrorZ + 1.0 - p.z) < 1.2);
    if (idx === -1) return '';

    if (!puzzle.isPowered()) {
      return 'The mirrors are dark — restore power in the Control Room first';
    }

    if (use) {
      const res = puzzle.interact(idx, { x: mirrors[idx].x, y: 1.2, z: mirrorZ });
      feedbackText = res.message;
      feedbackTimer = res.outcome === 'solved' ? 3.5 : 2.0;
      if (res.outcome === 'solved') {
        mirrors[idx].glassMat.color.setHex(0xd4a020);
        mirrors[idx].glassMat.emissive.setHex(0x6b4f08);
        mirrors[idx].figMat.opacity = 0;
      }
      return res.message;
    }

    return 'Press E to touch this reflection (find the one that moves wrong)';
  };

  const update = (dt: number, playerPos: Vec3): void => {
    if (dt <= 0) return;
    elapsed += dt;
    if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);

    const powered = puzzle.isPowered();
    const solved = puzzle.isSolved();

    mirrors.forEach((m, idx) => {
      if (!solved) {
        m.glassMat.emissive.setHex(powered ? 0x0e2a3d : 0x050911);
      }

      const activeVis = powered && !solved;
      m.figMat.opacity = activeVis ? 0.65 : 0;
      if (activeVis) {
        const offX = puzzle.getReflectionOffsetX(idx, playerPos.x, m.x, elapsed);
        m.figure.position.x = m.x + offX;
        // Anomaly reflection also subtly tilts its head the wrong way.
        m.head.rotation.z = idx === puzzle.anomalyIndex ? Math.sin(elapsed * 2.4) * 0.25 : 0;
      }
    });
  };

  return Object.assign(interact, { update, puzzle });
}
