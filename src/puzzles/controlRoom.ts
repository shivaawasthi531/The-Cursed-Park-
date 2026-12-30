import * as THREE from 'three';
import { emit } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from '../world/textures';

export interface BreakerDef {
  id: number;
  label: string;
}

export const CONTROL_BREAKERS: readonly BreakerDef[] = [
  { id: 0, label: 'Main Feed' },
  { id: 1, label: 'Carousel Line' },
  { id: 2, label: 'Ferris Coil' },
  { id: 3, label: 'Mirror Wing' },
];

export interface ControlRoomOptions {
  /** World-space position where breaker noise events originate. */
  panelPosition?: Vec3;
  /** Minimum calm pause (seconds) before flipping another breaker without sparking. */
  safeIntervalSeconds?: number;
  /** Optional emitters for isolated headless tests. */
  emitNoise?: (position: Vec3, loudness: number) => void;
  emitSolved?: () => void;
}

export interface BreakerResult {
  outcome: 'flipped' | 'spark' | 'solved' | 'already-on' | 'already-solved';
  loudnessEmitted: number;
  message: string;
  activeCount: number;
  total: number;
}

/**
 * Pure Control Room "restore power without drawing attention" puzzle.
 *
 * Flipping each breaker restores a circuit AND emits a `playerNoise` event
 * via the shared event bus. Flipping too quickly triggers a loud spark spike.
 * When all 4 breakers are ON, emits `puzzleSolved` with `{ reward: 'power' }`.
 */
export class ControlRoomPuzzle {
  readonly panelPosition: Vec3;
  readonly safeIntervalSeconds: number;
  readonly states: boolean[];

  private solved = false;
  private timeSinceLastFlip = 99;
  private readonly emitNoise: (position: Vec3, loudness: number) => void;
  private readonly emitSolved: () => void;

  constructor(options: ControlRoomOptions = {}) {
    this.panelPosition = options.panelPosition ?? { x: 31.2, y: 1.2, z: 27.6 };
    this.safeIntervalSeconds = options.safeIntervalSeconds ?? 2.2;
    this.states = CONTROL_BREAKERS.map(() => false);
    this.emitNoise = options.emitNoise ?? ((position, loudness) => emit('playerNoise', { position, loudness }));
    this.emitSolved = options.emitSolved ?? (() => emit('puzzleSolved', { reward: 'power' }));
  }

  isSolved(): boolean {
    return this.solved;
  }

  getActiveCount(): number {
    return this.states.filter(Boolean).length;
  }

  update(dt: number): void {
    if (dt > 0) this.timeSinceLastFlip += dt;
  }

  interact(breakerId: number): BreakerResult {
    if (this.solved) {
      return {
        outcome: 'already-solved',
        loudnessEmitted: 0,
        message: 'Park power is already restored',
        activeCount: this.states.length,
        total: this.states.length,
      };
    }

    if (breakerId < 0 || breakerId >= this.states.length) {
      return {
        outcome: 'already-on',
        loudnessEmitted: 0,
        message: 'Unknown breaker',
        activeCount: this.getActiveCount(),
        total: this.states.length,
      };
    }

    const def = CONTROL_BREAKERS[breakerId];
    if (this.states[breakerId]) {
      return {
        outcome: 'already-on',
        loudnessEmitted: 0,
        message: `${def.label} is already live`,
        activeCount: this.getActiveCount(),
        total: this.states.length,
      };
    }

    const rushed = this.timeSinceLastFlip < this.safeIntervalSeconds;
    this.timeSinceLastFlip = 0;
    this.states[breakerId] = true;

    const active = this.getActiveCount();
    if (active === this.states.length) {
      this.solved = true;
      const loudness = 1.25;
      this.emitNoise({ ...this.panelPosition }, loudness);
      this.emitSolved();
      return {
        outcome: 'solved',
        loudnessEmitted: loudness,
        message: 'Power restored! Rides and Mirror House are online',
        activeCount: active,
        total: this.states.length,
      };
    }

    const loudness = rushed ? 1.15 : 0.65;
    this.emitNoise({ ...this.panelPosition }, loudness);
    return {
      outcome: rushed ? 'spark' : 'flipped',
      loudnessEmitted: loudness,
      message: rushed
        ? `SPARK! ${def.label} tripped loud (${active}/${this.states.length}) — wait between flips`
        : `${def.label} engaged (${active}/${this.states.length})`,
      activeCount: active,
      total: this.states.length,
    };
  }

  reset(): void {
    this.solved = false;
    this.timeSinceLastFlip = 99;
    this.states.fill(false);
  }
}

/**
 * 3D Control Room breaker panel placed inside house site[2] of `src/world/map.ts`
 * (center: x=32, z=30, width=7, depth=6, front door at z=33, hide locker at x=33.6, z=27.7).
 */
export function createControlRoom(scene: THREE.Scene, options: ControlRoomOptions = {}) {
  const puzzle = new ControlRoomPuzzle(options);

  const panelMat = pbr(0x1b1e21, 0x55524b, 'rust', 2, 0.94, 1.8, { seed: 611, weather: 0.72 });
  panelMat.metalness = 0.42;
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.35), panelMat);
  cabinet.position.set(30.8, 1.1, 27.35);
  scene.add(cabinet);

  const xs = [29.6, 30.4, 31.2, 32.0];
  const leverZ = 27.58;
  const leverMat = panelMat.clone();
  leverMat.color.setHex(0x7a7971).multiplyScalar(0.78);
  leverMat.metalness = 0.5;

  const visuals = CONTROL_BREAKERS.map((def, i) => {
    const x = xs[i];
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.14), leverMat);
    lever.position.set(x, 1.15, leverZ);
    scene.add(lever);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xb45309 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bulbMat);
    bulb.position.set(x, 1.62, 27.55);
    scene.add(bulb);

    return { x, def, lever, bulbMat, tilt: -0.45 };
  });

  // Overhead warning light flashes briefly on spark/surge noise spike.
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0x331111 });
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), strobeMat);
  strobe.position.set(30.8, 2.45, 27.5);
  scene.add(strobe);

  let sparkFlash = 0;
  let feedbackText = '';
  let feedbackTimer = 0;

  const interact = (p: Vec3, use: boolean): string => {
    if (feedbackTimer > 0) return feedbackText;
    if (puzzle.isSolved()) return '';

    const idx = visuals.findIndex(v => Math.hypot(v.x - p.x, 28.2 - p.z) < 0.95);
    if (idx === -1) return '';

    if (use) {
      const res = puzzle.interact(idx);
      feedbackText = res.message;
      feedbackTimer = res.outcome === 'solved' ? 3.2 : res.outcome === 'spark' ? 2.4 : 1.4;
      if (res.outcome === 'spark' || res.outcome === 'solved') {
        sparkFlash = res.outcome === 'solved' ? 1.8 : 1.1;
      }
      return res.message;
    }

    return puzzle.states[idx]
      ? `${CONTROL_BREAKERS[idx].label} is ON`
      : `Press E to flip ${CONTROL_BREAKERS[idx].label} breaker (makes noise)`;
  };

  const update = (dt: number): void => {
    if (dt <= 0) return;
    puzzle.update(dt);
    if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
    if (sparkFlash > 0) sparkFlash = Math.max(0, sparkFlash - dt);

    visuals.forEach((v, i) => {
      const on = puzzle.states[i];
      v.tilt = THREE.MathUtils.damp(v.tilt, on ? 0.45 : -0.45, 10, dt);
      v.lever.rotation.x = v.tilt;
      v.bulbMat.color.setHex(on ? 0x34d399 : 0xd97706);
    });

    if (sparkFlash > 0) {
      strobeMat.color.setHex(Math.sin(sparkFlash * 28) > 0 ? 0xff2a2a : 0x551111);
    } else {
      strobeMat.color.setHex(puzzle.isSolved() ? 0x166534 : 0x2a1414);
    }
  };

  return Object.assign(interact, { update, puzzle });
}
