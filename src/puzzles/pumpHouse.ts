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
  private valveAge: number[] = [0, 0, 0, 0];
  private solved = false;
  private drained = false;
  private readonly onSolved: () => void;
  private readonly onWrongOrder?: (expectedId: number, pressedId: number) => void;

  static readonly DECAY_SECONDS = 20;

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

  update(dt: number): string | null {
    if (this.solved || dt <= 0) return null;
    for (let i = 0; i < this.valves.length; i += 1) {
      if (!this.valves[i].open) {
        this.valveAge[i] = 0;
        continue;
      }
      this.valveAge[i] += dt;
      if (this.valveAge[i] >= PumpValvePuzzle.DECAY_SECONDS) {
        this.valves[i].open = false;
        this.valves[i].targetAngle = 0;
        this.valveAge[i] = 0;
        this.entered = this.entered.filter(id => id !== i);
        return `${this.valves[i].name} valve pressure bled out and snapped shut!`;
      }
    }
    return null;
  }

  /** Interact with a valve by ID (0..3). */
  interact(valveId: number): InteractResult {
    if (this.solved) {
      return {
        outcome: 'already-solved',
        message: 'Pump redirected to the Control Room',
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
    this.valveAge[valveId] = 0;
    this.entered.push(valveId);

    if (this.checkSolution()) {
      this.solved = true;
      this.drained = true;
      console.log('[audio stub] Heavy pump roar — tunnel drained!');
      this.onSolved();
      return {
        outcome: 'solved',
        message: 'Pump redirected to Control Room! Short circuits prevented and door lock released.',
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
    this.valveAge = [0, 0, 0, 0];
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

function makePressurePlaque(pressures: readonly number[]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 192;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1b1d20'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#9b8358'; g.lineWidth = 6; g.strokeRect(4, 4, c.width - 8, c.height - 8);
  g.fillStyle = '#f2e6c8'; g.font = 'bold 26px Georgia'; g.textAlign = 'center';
  g.fillText('TURN VALVES: LOWEST PSI → HIGHEST', c.width / 2, 36);
  g.fillStyle = '#d98a5f'; g.font = 'bold 18px sans-serif';
  g.fillText('Valves shut after 20s  ·  DO NOT TOUCH PURPLE', c.width / 2, 64);

  const step = c.width / (PUMP_VALVES.length + 1);
  PUMP_VALVES.forEach((def, idx) => {
    const x = step * (idx + 1);
    const hex = `#${def.hex.toString(16).padStart(6, '0')}`;
    g.fillStyle = hex;
    g.beginPath();
    g.arc(x, 114, 24, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#111';
    g.lineWidth = 3;
    g.stroke();

    g.fillStyle = '#f0e6cc';
    g.font = 'bold 20px sans-serif';
    g.fillText(`${def.name.toUpperCase()}: ${pressures[def.id]} PSI`, x, 166);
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
  const puzzle = new PumpValvePuzzle({
    ...options,
    onWrongOrder: (expected, pressed) => {
      options.onWrongOrder?.(expected, pressed);
      emit('playerNoise', { position: { x: 34, y: 1.2, z: -35.8 }, loudness: 1.25 });
    },
  });
  const pressureByValve = PUMP_VALVES.map(def => 18 + puzzle.solution.indexOf(def.id) * 17 + Math.floor(Math.random() * 5));

  // Mount PSI plaque cleanly on the unobstructed right wall facing inward (-X).
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 1.18),
    new THREE.MeshBasicMaterial({ map: makePressurePlaque(pressureByValve) }),
  );
  plaque.position.set(37.82, 2.02, -33.8);
  plaque.rotation.y = -Math.PI / 2;
  scene.add(plaque);
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.34), new THREE.MeshBasicMaterial({ color: 0xe8ddb8, side: THREE.DoubleSide }));
  note.position.set(37.1, 0.7, -35.2); note.rotation.x = -Math.PI / 2; scene.add(note);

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
    const wheelMat = new THREE.MeshStandardMaterial({
      color: def.hex,
      emissive: def.hex,
      emissiveIntensity: 0.28,
      roughness: 0.42,
      metalness: 0.35,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.048, 8, 20), wheelMat);
    wheel.add(rim);
    for (let s = 0; s < 2; s += 1) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.048, 0.048), wheelMat);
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

  // 5th red-herring bypass valve (must stay untouched)
  const herringX = 37.3;
  const herringPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 10), pipeMat);
  herringPipe.position.set(herringX, 1.2, valveZ - 0.18);
  scene.add(herringPipe);
  const herringWheel = new THREE.Group();
  herringWheel.position.set(herringX, 1.2, valveZ + 0.08);
  const herringMat = new THREE.MeshStandardMaterial({
    color: 0x8b42d9,
    emissive: 0x8b42d9,
    emissiveIntensity: 0.26,
    roughness: 0.42,
    metalness: 0.35,
  });
  herringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 20), herringMat));
  for (let s = 0; s < 2; s += 1) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.045, 0.045), herringMat);
    spoke.rotation.z = s * (Math.PI / 2);
    herringWheel.add(spoke);
  }
  scene.add(herringWheel);

  // Water pressure bar (green once drained!)
  const gaugeMat = new THREE.MeshBasicMaterial({ color: 0x2b7de9 });
  const gauge = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 0.14), gaugeMat);
  gauge.position.set(34, 0.25, -36.5);
  scene.add(gauge);

  let errorFlashTimer = 0;
  let feedbackText = '';
  let feedbackTimer = 0;
  let clueTaken = false;

  const interact = (p: Vec3, use: boolean): string => {
    if (!clueTaken && Math.hypot(p.x - 37.1, p.z + 35.2) < 1.25) {
      if (use) {
        clueTaken = true; note.visible = false;
        emit('clueFound', { id: 'pump-pressure', text: 'Pump note: open the 4 gauge-listed valves from lowest PSI to highest within 20s each. Leave the purple bypass valve untouched.' });
      }
      return 'Press E to take the pump pressure note';
    }
    if (feedbackTimer > 0) return feedbackText;
    if (puzzle.isSolved()) return '';

    if (Math.hypot(herringX - p.x, valveZ + 0.6 - p.z) < 1.1) {
      if (use) {
        puzzle.reset();
        errorFlashTimer = 1.1;
        feedbackText = 'Bypass trap! Progress reset and a loud steam surge echoed outside.';
        feedbackTimer = 2.6;
        emit('playerNoise', { position: { x: herringX, y: 1.2, z: valveZ }, loudness: 1.35 });
        return feedbackText;
      }
      return 'Press E to turn Bypass valve (unmarked)';
    }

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
      }
      return result.message;
    }

    return state.open
      ? `${def.name} valve is open`
      : `Press E to turn ${def.name} valve`;
  };

  const update = (dt: number): void => {
    if (dt <= 0) return;
    const decayMessage = puzzle.update(dt);
    if (decayMessage) {
      feedbackText = decayMessage;
      feedbackTimer = 2.0;
    }
    if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
    if (errorFlashTimer > 0) errorFlashTimer = Math.max(0, errorFlashTimer - dt);

    const pressure = puzzle.getEnteredSequence().length / puzzle.solution.length;
    gauge.scale.x = Math.max(0.08, pressure);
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
