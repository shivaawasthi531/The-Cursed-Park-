import * as THREE from 'three';
import { emit, on } from '../shared/events';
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
  { id: 4, label: 'Park Lights' },
];

const BREAKER_SAFE_INTERVAL: readonly number[] = [1.2, 1.2, 1.2, 4.0, 1.2];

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
  readonly solution: readonly number[];

  private solved = false;
  private pumpRedirected = false;
  private timeSinceLastFlip = 99;
  private consecutiveSparks = 0;
  private readonly emitNoise: (position: Vec3, loudness: number) => void;
  private readonly emitSolved: () => void;

  constructor(options: ControlRoomOptions = {}) {
    this.panelPosition = options.panelPosition ?? { x: 31.2, y: 1.2, z: 27.6 };
    this.safeIntervalSeconds = options.safeIntervalSeconds ?? 2.2;
    this.states = CONTROL_BREAKERS.map(() => false);
    const order = [0, 1, 2, 3, 4];
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.solution = order;
    this.emitNoise = options.emitNoise ?? ((position, loudness) => emit('playerNoise', { position, loudness }));
    this.emitSolved = options.emitSolved ?? (() => emit('puzzleSolved', { reward: 'power' }));
    on('puzzleSolved', ({ reward }) => {
      if (reward === 'tunnel') this.pumpRedirected = true;
    });
  }

  isPumpRedirected(): boolean {
    return this.pumpRedirected;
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

    const requiredInterval = BREAKER_SAFE_INTERVAL[breakerId] ?? this.safeIntervalSeconds;
    const tooFast = !this.pumpRedirected && this.getActiveCount() > 0 && this.timeSinceLastFlip < requiredInterval;
    this.timeSinceLastFlip = 0;
    const expected = this.solution[this.getActiveCount()];
    if (breakerId !== expected || tooFast) {
      this.states.fill(false);
      if (this.pumpRedirected) {
        return {
          outcome: 'spark', loudnessEmitted: 0,
          message: 'Wrong breaker order — pump cooling prevented a short circuit.',
          activeCount: 0, total: this.states.length,
        };
      }
      this.consecutiveSparks += 1;
      const loudness = 1.35;
      this.emitNoise({ ...this.panelPosition }, loudness);
      if (this.consecutiveSparks >= 2) {
        this.consecutiveSparks = 0;
        emit('powerBlackout', { duration: 5 });
        return {
          outcome: 'spark', loudnessEmitted: loudness,
          message: 'Two consecutive sparks! Local grid shorted — flashlight blacked out for 5s.',
          activeCount: 0, total: this.states.length,
        };
      }
      return {
        outcome: 'spark', loudnessEmitted: loudness,
        message: tooFast
          ? `${def.label} tripped! Redirect the Pump House first or wait ${requiredInterval.toFixed(0)}s.`
          : 'The wiring diagram flashed red. Breakers reset and the spark rang through the park.',
        activeCount: 0, total: this.states.length,
      };
    }
    this.consecutiveSparks = 0;
    this.states[breakerId] = true;
    if (breakerId === 4) emit('lightsRestored', {});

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

    const loudness = 0.65;
    this.emitNoise({ ...this.panelPosition }, loudness);
    return {
      outcome: 'flipped',
      loudnessEmitted: loudness,
      message: `${def.label} engaged (${active}/${this.states.length})`,
      activeCount: active,
      total: this.states.length,
    };
  }

  reset(): void {
    this.solved = false;
    this.timeSinceLastFlip = 99;
    this.consecutiveSparks = 0;
    this.states.fill(false);
  }
}

/**
 * 3D Control Room breaker panel placed inside house site[2] of `src/world/map.ts`
 * (center: x=32, z=30, width=7, depth=6, front door at z=33, hide locker at x=33.6, z=27.7).
 */
function makeWiringDiagram(solution: readonly number[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = 440; canvas.height = 310;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e4d5ae'; ctx.fillRect(0, 0, 440, 310);
  ctx.strokeStyle = '#392d20'; ctx.lineWidth = 5; ctx.strokeRect(5, 5, 430, 300);
  ctx.fillStyle = '#241b12'; ctx.font = 'bold 22px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('FLIP BREAKERS IN ORDER (1 → 5)', 220, 34);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#5c2419';
  ctx.fillText('Park Lights coil turns on ALL park lamps', 220, 56);
  const colors = ['#d93b3b', '#e39a2d', '#3b82d9', '#39b56a', '#e8c66a'];
  solution.forEach((id, step) => {
    const y = 94 + step * 40;
    ctx.strokeStyle = colors[id]; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(46, y); ctx.lineTo(350, y); ctx.stroke();
    ctx.fillStyle = '#241b12'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`${step + 1}. ${CONTROL_BREAKERS[id].label}`, 52, y - 10);
    ctx.textAlign = 'right'; ctx.fillText(String(step + 1), 392, y + 6);
  });
  return new THREE.CanvasTexture(canvas);
}

function makeBreakerLabel(label: string, hex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b1a17'; ctx.fillRect(0, 0, 160, 48);
  ctx.strokeStyle = hex; ctx.lineWidth = 5; ctx.strokeRect(3, 3, 154, 42);
  ctx.fillStyle = '#f2e8cf'; ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 80, 24);
  return new THREE.CanvasTexture(canvas);
}

export function createControlRoom(scene: THREE.Scene, options: ControlRoomOptions = {}) {
  const puzzle = new ControlRoomPuzzle(options);

  const panelMat = pbr(0x1b1e21, 0x55524b, 'rust', 2, 0.94, 1.8, { seed: 611, weather: 0.72 });
  panelMat.metalness = 0.42;
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, 0.35), panelMat);
  cabinet.position.set(31.1, 1.1, 27.35);
  scene.add(cabinet);
  const diagram = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 1.1), new THREE.MeshBasicMaterial({ map: makeWiringDiagram(puzzle.solution) }));
  diagram.position.set(34.15, 1.85, 27.38); scene.add(diagram);

  // Hand-written warning sign taped to the breaker panel
  const signCanvas = document.createElement('canvas'); signCanvas.width = 320; signCanvas.height = 96;
  const sg = signCanvas.getContext('2d')!;
  sg.fillStyle = '#e6d8a8'; sg.fillRect(0, 0, 320, 96);
  sg.fillStyle = '#6b1814'; sg.font = 'bold 20px Georgia'; sg.textAlign = 'center';
  sg.fillText('PARK LIGHTS ARE OFFLINE', 160, 36);
  sg.fillStyle = '#1f1810'; sg.font = 'bold 16px Georgia';
  sg.fillText('WAIT 4s ON MIRROR WING · FLIP PARK LIGHTS', 160, 68);
  const tapedSign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.36), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas) }));
  tapedSign.position.set(31.1, 2.02, 27.54);
  scene.add(tapedSign);

  // Spark/ember particle burst on wrong order / fast flip
  const emberCount = 24;
  const emberPos = new Float32Array(emberCount * 3);
  const emberVel = Array.from({ length: emberCount }, () => new THREE.Vector3());
  const emberLife = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i += 1) emberPos[i * 3 + 1] = -50;
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0xffa838, size: 0.07, transparent: true, opacity: 0.9, depthWrite: false }));
  embers.frustumCulled = false;
  scene.add(embers);
  let embersActive = false;
  const triggerEmbers = (originX: number) => {
    embersActive = true;
    for (let i = 0; i < emberCount; i += 1) {
      emberPos[i * 3] = originX + (Math.random() - 0.5) * 0.25;
      emberPos[i * 3 + 1] = 1.2 + (Math.random() - 0.5) * 0.25;
      emberPos[i * 3 + 2] = 27.65;
      emberVel[i].set((Math.random() - 0.5) * 2.4, 0.4 + Math.random() * 1.8, 0.4 + Math.random() * 1.4);
      emberLife[i] = 0.35 + Math.random() * 0.45;
    }
    emberGeo.attributes.position.needsUpdate = true;
  };

  const xs = [29.45, 30.25, 31.05, 31.85, 32.65];
  const leverZ = 27.58;
  const leverMat = panelMat.clone();
  leverMat.color.setHex(0x7a7971).multiplyScalar(0.78);
  leverMat.metalness = 0.5;

  const breakerHex = ['#d93b3b', '#e39a2d', '#3b82d9', '#39b56a', '#e8c66a'];
  const visuals = CONTROL_BREAKERS.map((def, i) => {
    const x = xs[i];
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.14), leverMat);
    lever.position.set(x, 1.15, leverZ);
    scene.add(lever);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xb45309 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bulbMat);
    bulb.position.set(x, 1.62, 27.55);
    scene.add(bulb);

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.2),
      new THREE.MeshBasicMaterial({ map: makeBreakerLabel(def.label, breakerHex[i]) }),
    );
    plate.position.set(x, 1.42, 27.55);
    scene.add(plate);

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
      if (res.outcome === 'spark') triggerEmbers(visuals[idx].x);
      return res.message;
    }

    const nextStep = puzzle.getActiveCount() + 1;
    const targetName = CONTROL_BREAKERS[puzzle.solution[puzzle.getActiveCount()]].label;
    return puzzle.states[idx]
      ? `${CONTROL_BREAKERS[idx].label} is ON (Next: #${nextStep} ${targetName})`
      : `Press E to flip ${CONTROL_BREAKERS[idx].label} — Diagram order #${nextStep}: ${targetName}`;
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
    if (embersActive) {
      const pos = emberGeo.attributes.position as THREE.BufferAttribute;
      let alive = false;
      for (let i = 0; i < emberCount; i += 1) {
        if (emberLife[i] <= 0) { pos.setY(i, -50); continue; }
        alive = true; emberLife[i] -= dt; emberVel[i].y -= 6 * dt;
        pos.setXYZ(i, pos.getX(i) + emberVel[i].x * dt, pos.getY(i) + emberVel[i].y * dt, pos.getZ(i) + emberVel[i].z * dt);
      }
      pos.needsUpdate = true;
      if (!alive) embersActive = false;
    }
  };

  return Object.assign(interact, { update, puzzle });
}
