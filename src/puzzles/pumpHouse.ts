import * as THREE from 'three';
import { emit } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from '../world/textures';

export type ValveOutcome = 'turned' | 'wrong' | 'solved' | 'already-open' | 'already-solved';

export interface ValveDef {
  id: number;
  name: string;
  hex: number;
}

export const PUMP_VALVES: readonly ValveDef[] = [
  { id: 0, name: 'Red', hex: 0xd93b3b },
  { id: 1, name: 'Amber', hex: 0xe39a2d },
  { id: 2, name: 'Blue', hex: 0x3b82d9 },
  { id: 3, name: 'Green', hex: 0x39b56a },
];

export interface ValveState {
  id: number;
  name: string;
  open: boolean;
  /** Target wheel angle in radians (0 = closed, PI = open). */
  targetAngle: number;
}

export interface PumpPuzzleOptions {
  /** Exact sequence of valve IDs required to drain the tunnel. Randomized if omitted. */
  solution?: readonly number[];
  /** Optional override for emitting completion (default: `emit('puzzleSolved', { reward: 'tunnel' })`). */
  onSolved?: () => void;
  /** Optional feedback hook on wrong order (stub sound/visual cue). */
  onWrongOrder?: (expectedId: number, pressedId: number) => void;
}

export interface InteractResult {
  outcome: ValveOutcome;
  message: string;
  progress: number;
  total: number;
}

/**
 * Pure, reusable valve-order puzzle state machine (no Three.js dependency).
 *
 * Player must turn each valve in `solution` order:
 * - Correct valve -> stays open, advances progress.
 * - Final correct valve -> marks solved, drains tunnel, emits `puzzleSolved` ({ reward: 'tunnel' }).
 * - Wrong valve -> resets all valves + emits feedback cue (sound stub until Phase 4 audio.ts).
 */
export class PumpValvePuzzle {
  readonly solution: readonly number[];
  readonly valves: ValveState[];

  private entered: number[] = [];
  private solved = false;
  private drained = false;
  private readonly onSolved: () => void;
  private readonly onWrongOrder?: (expectedId: number, pressedId: number) => void;

  constructor(options: PumpPuzzleOptions = {}) {
    this.solution = options.solution ? [...options.solution] : createRandomValveOrder(PUMP_VALVES.length);
    this.valves = PUMP_VALVES.map(v => ({
      id: v.id,
      name: v.name,
      open: false,
      targetAngle: 0,
    }));
    this.onSolved = options.onSolved ?? (() => emit('puzzleSolved', { reward: 'tunnel' }));
    this.onWrongOrder = options.onWrongOrder;
  }

  /** Returns true when all valves have been opened in the exact target order. */
  checkSolution(): boolean {
    if (this.entered.length !== this.solution.length) return false;
    return this.entered.every((id, i) => id === this.solution[i]);
  }

  isSolved(): boolean {
    return this.solved;
  }

  isDrained(): boolean {
    return this.drained;
  }

  getEnteredSequence(): readonly number[] {
    return this.entered;
  }

  /** Interact with a valve by ID (0..3). */
  interact(valveId: number): InteractResult {
    if (this.solved) {
      return {
        outcome: 'already-solved',
        message: 'Tunnel already drained',
        progress: this.solution.length,
        total: this.solution.length,
      };
    }

    const valve = this.valves[valveId];
    if (!valve) {
      return {
        outcome: 'wrong',
        message: 'Unknown valve',
        progress: this.entered.length,
        total: this.solution.length,
      };
    }

    if (valve.open) {
      return {
        outcome: 'already-open',
        message: `${valve.name} valve is already open`,
        progress: this.entered.length,
        total: this.solution.length,
      };
    }

    const expectedId = this.solution[this.entered.length];
    if (valveId !== expectedId) {
      // Wrong order: steam hiss / clang stub (replaced by Howler cue in Phase 4 audio.ts)
      console.log(`[audio stub] Pump clang/hiss! Wrong valve (${valve.name}), expected ${PUMP_VALVES[expectedId].name}. Resetting valves.`);
      this.onWrongOrder?.(expectedId, valveId);
      this.resetValves();
      return {
        outcome: 'wrong',
        message: 'Pressure surge! Wrong order — valves reset',
        progress: 0,
        total: this.solution.length,
      };
    }

    valve.open = true;
    valve.targetAngle = Math.PI;
    this.entered.push(valveId);

    if (this.checkSolution()) {
      this.solved = true;
      this.drained = true;
      console.log('[audio stub] Heavy pump roar — tunnel drained!');
      this.onSolved();
      return {
        outcome: 'solved',
        message: 'The tunnel is draining!',
        progress: this.solution.length,
        total: this.solution.length,
      };
    }

    return {
      outcome: 'turned',
      message: `${valve.name} valve opened (${this.entered.length}/${this.solution.length})`,
      progress: this.entered.length,
      total: this.solution.length,
    };
  }

  resetValves(): void {
    this.entered = [];
    for (const v of this.valves) {
      v.open = false;
      v.targetAngle = 0;
    }
  }

  reset(): void {
    this.solved = false;
    this.drained = false;
    this.resetValves();
  }
}

function createRandomValveOrder(count: number): number[] {
  const ids = Array.from({ length: count }, (_, i) => i);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

function makeOrderPlaque(order: readonly number[]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 140;
  const g = c.getContext('2d')!;
  g.fillStyle = '#201e1a';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#6c5a3c';
  g.lineWidth = 6;
  g.strokeRect(4, 4, c.width - 8, c.height - 8);

  g.fillStyle = '#d8ccb0';
  g.font = 'bold 26px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('DRAINAGE VALVE ORDER', c.width / 2, 34);

  const step = c.width / (order.length + 1);
  order.forEach((id, idx) => {
    const def = PUMP_VALVES[id];
    const x = step * (idx + 1);
    g.fillStyle = `#${def.hex.toString(16).padStart(6, '0')}`;
    g.beginPath();
    g.arc(x, 82, 22, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#111';
    g.lineWidth = 3;
    g.stroke();

    g.fillStyle = '#ffffff';
    g.font = 'bold 20px sans-serif';
    g.fillText(String(idx + 1), x, 89);

    g.fillStyle = '#cbbda0';
    g.font = '16px sans-serif';
    g.fillText(def.name.toUpperCase(), x, 124);
  });

  return new THREE.CanvasTexture(c);
}

/**
 * 3D Pump House valve puzzle placed inside house site[1] of `src/world/map.ts`
 * (center: x=34, z=-34, width=8, depth=6, front door at z=-31 facing +z).
 *
 * Compatible with M1's `(p: Vec3, use: boolean) => string` prompt loop,
 * plus `.update(dt)` for smooth wheel spin / error flash feedback.
 */
export function createPumpHouse(scene: THREE.Scene, options: PumpPuzzleOptions = {}) {
  const puzzle = new PumpValvePuzzle(options);

  // Back wall order plaque inside pump house (x=34, z=-36.82 facing +z)
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.9),
    new THREE.MeshBasicMaterial({ map: makeOrderPlaque(puzzle.solution) }),
  );
  plaque.position.set(34, 2.15, -36.82);
  scene.add(plaque);

  const pipeMat = pbr(0x211d19, 0x68452f, 'rust', 2, 0.96, 2.4, { seed: 521, weather: 0.9 });
  pipeMat.metalness = 0.38;
  const valveMetal = pbr(0x211d19, 0x68452f, 'rust', 1, 0.94, 2.2, { seed: 523, weather: 0.82 });
  valveMetal.metalness = 0.42;
  const xs = [31.75, 33.25, 34.75, 36.25];
  const valveZ = -35.85;

  const visuals = PUMP_VALVES.map((def, idx) => {
    const x = xs[idx];

    // Vertical feed pipe
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 10), pipeMat);
    pipe.position.set(x, 1.2, valveZ - 0.18);
    scene.add(pipe);

    // Wheel assembly (rotates around Z axis when turned)
    const wheel = new THREE.Group();
    wheel.position.set(x, 1.2, valveZ + 0.08);
    const wheelMat = valveMetal.clone();
    wheelMat.color.setHex(def.hex).multiplyScalar(0.72);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 20), wheelMat);
    wheel.add(rim);
    for (let s = 0; s < 2; s += 1) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.045, 0.045), wheelMat);
      spoke.rotation.z = s * (Math.PI / 2);
      wheel.add(spoke);
    }
    scene.add(wheel);

    // Status bulb above each valve
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bulbMat);
    bulb.position.set(x, 1.72, valveZ + 0.06);
    scene.add(bulb);

    return { x, wheel, bulbMat, angle: 0 };
  });

  // Water pressure bar (green once drained!)
  const gaugeMat = new THREE.MeshBasicMaterial({ color: 0x2b7de9 });
  const gauge = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 0.14), gaugeMat);
  gauge.position.set(34, 0.25, -36.5);
  scene.add(gauge);

  let errorFlashTimer = 0;
  let feedbackText = '';
  let feedbackTimer = 0;

  const interact = (p: Vec3, use: boolean): string => {
    if (feedbackTimer > 0) return feedbackText;
    if (puzzle.isSolved()) return '';

    const nearIdx = visuals.findIndex(v => Math.hypot(v.x - p.x, valveZ + 0.6 - p.z) < 1.25);
    if (nearIdx === -1) return '';

    const def = PUMP_VALVES[nearIdx];
    const state = puzzle.valves[nearIdx];

    if (use) {
      const result = puzzle.interact(nearIdx);
      feedbackText = result.message;
      feedbackTimer = result.outcome === 'wrong' ? 2.4 : result.outcome === 'solved' ? 3.2 : 1.1;
      if (result.outcome === 'wrong') {
        errorFlashTimer = 1.0;
      } else if (result.outcome === 'solved') {
        gaugeMat.color.setHex(0x34d399);
        gauge.scale.x = 0.08;
      }
      return result.message;
    }

    return state.open
      ? `${def.name} valve is open`
      : `Press E to turn ${def.name} valve`;
  };

  const update = (dt: number): void => {
    if (dt <= 0) return;
    if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
    if (errorFlashTimer > 0) errorFlashTimer = Math.max(0, errorFlashTimer - dt);

    visuals.forEach((v, idx) => {
      const target = puzzle.valves[idx].targetAngle;
      v.angle = THREE.MathUtils.damp(v.angle, target, 8, dt);
      v.wheel.rotation.z = v.angle;

      if (errorFlashTimer > 0) {
        v.bulbMat.color.setHex(0xff2a2a);
      } else if (puzzle.valves[idx].open) {
        v.bulbMat.color.setHex(0x34d399);
      } else {
        v.bulbMat.color.setHex(0x282828);
      }
    });
  };

  return Object.assign(interact, { update, puzzle });
}
