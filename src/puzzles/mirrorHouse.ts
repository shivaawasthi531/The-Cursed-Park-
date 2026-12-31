import * as THREE from 'three';
import { emit, on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from '../world/textures';

export interface MirrorHouseOptions {
  /** Number of mirrors in the room (default: 6). */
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
 * - Interacting with the anomaly emits `puzzleSolved` (`{ reward: 'cctvAccess' }`)
 *   for M1's `src/player/inventory.ts` to pick up.
 */
export class MirrorHousePuzzle {
  readonly mirrorCount: number;
  anomalyIndex: number;

  private powered: boolean;
  private solved = false;
  private wrongPicks = 0;
  private swapTimer = 15;
  private bluffTimer = 4.5;
  private bluffRemaining = 0;
  private bluffIndex = -1;
  private readonly emitSolved: () => void;
  private readonly emitNoise: (position: Vec3, loudness: number) => void;

  constructor(options: MirrorHouseOptions = {}) {
    this.mirrorCount = options.mirrorCount ?? 6;
    this.anomalyIndex =
      options.anomalyIndex !== undefined
        ? options.anomalyIndex % this.mirrorCount
        : Math.floor(Math.random() * this.mirrorCount);
    this.powered = options.initiallyPowered ?? false;
    this.emitSolved = options.emitSolved ?? (() => emit('puzzleSolved', { reward: 'cctvAccess' }));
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

  update(dt: number): void {
    if (!this.powered || this.solved || dt <= 0) return;
    this.swapTimer -= dt;
    if (this.swapTimer <= 0) {
      this.swapTimer = 15;
      this.anomalyIndex = (this.anomalyIndex + 1 + Math.floor(Math.random() * (this.mirrorCount - 1))) % this.mirrorCount;
    }
    if (this.bluffRemaining > 0) {
      this.bluffRemaining = Math.max(0, this.bluffRemaining - dt);
    } else {
      this.bluffTimer -= dt;
      if (this.bluffTimer <= 0) {
        this.bluffTimer = 4.2 + Math.random() * 2.5;
        this.bluffRemaining = 0.65;
        this.bluffIndex = (this.anomalyIndex + 1 + Math.floor(Math.random() * (this.mirrorCount - 1))) % this.mirrorCount;
      }
    }
  }

  /**
   * Compute horizontal silhouette offset inside mirror `index` relative to player.
   * The anomaly mirror moves inverted + slightly jittered; near-anomalies briefly bluff.
   */
  getReflectionOffsetX(index: number, playerX: number, mirrorWorldX: number, elapsed: number): number {
    const relative = Math.max(-0.55, Math.min(0.55, (playerX - mirrorWorldX) * 0.45));
    if (index === this.anomalyIndex) {
      return -relative * 0.55 + Math.sin(Math.max(0, elapsed - 0.35) * 3.8) * 0.08;
    }
    if (this.bluffRemaining > 0 && index === this.bluffIndex) {
      return -relative * 0.35;
    }
    return relative;
  }

  interact(index: number, mirrorWorldPos: Vec3 = { x: -36, y: 1.2, z: 29.2 }): MirrorInteractResult {
    if (this.solved) {
      return { outcome: 'already-solved', message: 'CCTV access is already unlocked' };
    }
    if (!this.powered) {
      return {
        outcome: 'locked',
        message: 'The mirrors are dark — restore power in the Control Room first',
      };
    }
    if (index !== this.anomalyIndex) {
      this.wrongPicks += 1;
      this.emitNoise({ ...mirrorWorldPos }, this.wrongPicks >= 2 ? 1.4 : 0.4);
      return {
        outcome: 'wrong',
        message: this.wrongPicks >= 2
          ? 'The second wrong mirror rings loudly. Something is investigating.'
          : 'That reflection looks almost right. The glass gives a faint tap.',
      };
    }
    this.solved = true;
    this.emitSolved();
    return {
      outcome: 'solved',
      message: 'The wrong reflection shattered — CCTV access unlocked!',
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
  const xs = [-40.25, -38.55, -36.85, -35.15, -33.45, -31.75];
  const mirrorZ = 28.45;

  // Clear instruction sign mounted above the 6 mirrors.
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 768; signCanvas.height = 140;
  const sg = signCanvas.getContext('2d')!;
  sg.fillStyle = '#1b1414'; sg.fillRect(0, 0, 768, 140);
  sg.strokeStyle = '#9b7a38'; sg.lineWidth = 6; sg.strokeRect(4, 4, 760, 132);
  sg.fillStyle = '#f2e6c8'; sg.font = 'bold 28px Georgia'; sg.textAlign = 'center';
  sg.fillText('FIND THE ANOMALOUS MIRROR', 384, 44);
  sg.fillStyle = '#d9b58a'; sg.font = 'bold 19px sans-serif';
  sg.fillText('One reflection moves opposite & has a tarnished green frame', 384, 82);
  sg.fillStyle = '#c46a5a'; sg.font = 'bold 17px sans-serif';
  sg.fillText('Watch closely — it swaps every 15s and nearby mirrors can bluff!', 384, 114);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 0.96),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas) }),
  );
  sign.position.set(-36, 2.55, mirrorZ + 0.12);
  scene.add(sign);

  const normalFrameMat = pbr(0x3a2c12, 0x9b7a38, 'rust', 2, 0.72, 2.2, { seed: 719, weather: 0.72 });
  normalFrameMat.metalness = 0.55;
  const anomalyFrameMat = pbr(0x282c26, 0x5c6b54, 'rust', 2, 0.85, 2.2, { seed: 721, weather: 0.88 });
  anomalyFrameMat.metalness = 0.38;
  const mirrors = xs.map((x, idx) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.1, 0.14), normalFrameMat);
    frame.position.set(x, 1.15, mirrorZ);
    scene.add(frame);

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      emissive: 0x050911,
      roughness: 0.42,
      metalness: 0.48,
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.88), glassMat);
    glass.position.set(x, 1.15, mirrorZ + 0.08);
    scene.add(glass);

    // Identical base reflection color so only motion & tarnished frame distinguish the anomaly.
    const figMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
    });
    const figure = new THREE.Group();
    figure.position.set(x, 0.85, mirrorZ + 0.11);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.65, 4, 8), figMat);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), figMat);
    head.position.y = 0.58;
    figure.add(body, head);
    scene.add(figure);

    // Small mirror number tag (#1 - #6)
    const numC = document.createElement('canvas'); numC.width = 64; numC.height = 36;
    const ng = numC.getContext('2d')!;
    ng.fillStyle = '#1a1612'; ng.fillRect(0, 0, 64, 36);
    ng.fillStyle = '#e5d4aa'; ng.font = 'bold 22px Georgia'; ng.textAlign = 'center'; ng.textBaseline = 'middle';
    ng.fillText(`#${idx + 1}`, 32, 18);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(numC) }));
    tag.position.set(x, 0.22, mirrorZ + 0.1);
    scene.add(tag);

    return { x, frame, glassMat, figMat, figure, head };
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

    return `Press E to touch Mirror #${idx + 1} (find the one that moves opposite / tarnished frame)`;
  };

  const update = (dt: number, playerPos: Vec3): void => {
    if (dt <= 0) return;
    elapsed += dt;
    puzzle.update(dt);
    if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);

    const powered = puzzle.isPowered();
    const solved = puzzle.isSolved();

    mirrors.forEach((m, idx) => {
      m.frame.material = (!solved && idx === puzzle.anomalyIndex) ? anomalyFrameMat : normalFrameMat;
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
