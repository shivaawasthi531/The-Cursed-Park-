import * as THREE from 'three';
import { CONFIG } from '../shared/config';
import { on } from '../shared/events';
import type { Vec3 } from '../shared/types';

export type FlickerMode = 'steady' | 'gentle' | 'failing';

export interface LampSpec {
  position: Vec3;
  color?: number;
  intensity?: number;
  distance?: number;
  mode?: FlickerMode;
}

export interface LightingOptions {
  /** Lamp anchor positions around the park. Defaults to key landmarks (paths, houses, pump house, tunnel). */
  lamps?: LampSpec[];
  /** Maximum active Three.js PointLights (kept low for FPS). Default: 6. */
  maxPointLights?: number;
  /** Subscribe to `hourChanged` for subtle night progression shifts. Default: true. */
  subscribeToEvents?: boolean;
}

interface FlickerState {
  light: THREE.PointLight;
  baseIntensity: number;
  baseColor: THREE.Color;
  mode: FlickerMode;
  phase: number;
  speed: number;
  stutterTimer: number;
  stutterDip: number;
}

/**
 * Default atmospheric lamp positions around key park landmarks:
 * central spawn path, pump house entrance/interior, tunnel mouth, and crossroads.
 */
const DEFAULT_LAMPS: LampSpec[] = [
  { position: { x: 2.8, y: 3.2, z: 9 }, color: 0xffa640, intensity: 18, distance: 16, mode: 'gentle' },
  { position: { x: 34, y: 2.5, z: -34 }, color: 0xffb866, intensity: 20, distance: 14, mode: 'failing' }, // Pump house interior
  { position: { x: 34, y: 3.1, z: -29.5 }, color: 0xff9e3d, intensity: 16, distance: 15, mode: 'gentle' }, // Pump house door
  { position: { x: -32, y: 3.0, z: -22 }, color: 0xffa640, intensity: 16, distance: 15, mode: 'steady' }, // Garden shed
  { position: { x: 0, y: 3.2, z: 0 }, color: 0xffb055, intensity: 18, distance: 18, mode: 'gentle' }, // Park crossroad
  { position: { x: -14, y: 2.6, z: -48 }, color: 0xffb866, intensity: 15, distance: 12, mode: 'failing' }, // CCTV room
];

/**
 * Pure flicker intensity multiplier (0.25 .. 1.1) — cheap & allocation-free.
 */
export function computeFlickerMultiplier(
  time: number,
  phase: number,
  speed: number,
  mode: FlickerMode,
  evilHour: boolean,
  stutterDip = 1,
): number {
  if (mode === 'steady') {
    return evilHour ? 0.92 + Math.sin(time * 3.1 + phase) * 0.06 : 1.0;
  }
  const boost = evilHour ? 1.45 : 1.0;
  const wave =
    Math.sin(time * speed * boost + phase) * 0.08 +
    Math.sin(time * speed * 2.73 * boost + phase * 1.7) * 0.05;

  if (mode === 'gentle') {
    return Math.max(0.68, Math.min(1.1, 0.96 + wave));
  }

  // Failing bulb: organic dip plus occasional hard stutter.
  const raw = 0.88 + wave * 2.2;
  return Math.max(0.18, Math.min(1.12, raw * stutterDip));
}

/**
 * Night-time lighting system for "The Cursed Park":
 * - Cool dark-blue ambient fill so shadowed interiors remain moody but readable.
 * - Capped pool of warm flickering PointLights (no shadow maps -> high FPS).
 * - Subtle atmospheric shift on `hourChanged` (especially evil hour at 3:00 a.m.+).
 */
export function createLighting(scene: THREE.Scene, options: LightingOptions = {}) {
  const maxLights = options.maxPointLights ?? 6;
  const lampSpecs = (options.lamps?.length ? options.lamps : DEFAULT_LAMPS).slice(0, maxLights);

  // Dark blue night-time ambient tone (complements sky.ts moon & hemisphere light).
  const ambient = new THREE.AmbientLight(0x101728, 0.34);
  scene.add(ambient);

  const states: FlickerState[] = lampSpecs.map((spec, idx) => {
    const color = new THREE.Color(spec.color ?? 0xffa640);
    const intensity = spec.intensity ?? 18;
    const distance = spec.distance ?? 15;
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(spec.position.x, spec.position.y, spec.position.z);
    light.castShadow = false; // Keep lighting lightweight for FPS.
    scene.add(light);

    return {
      light,
      baseIntensity: intensity,
      baseColor: color,
      mode: spec.mode ?? (idx % 3 === 1 ? 'failing' : 'gentle'),
      phase: idx * 1.73 + 0.4,
      speed: 2.2 + (idx % 4) * 0.65,
      stutterTimer: 0.8 + (idx % 3) * 0.9,
      stutterDip: 1.0,
    };
  });

  const normalAmbientColor = new THREE.Color(0x101728);
  const evilAmbientColor = new THREE.Color(0x210e17);
  const evilLampTint = new THREE.Color(0xff5a36);
  const scratchColor = new THREE.Color();

  let currentHour = 0;
  let isEvilHour = false;
  let parkLightsOn = false;
  let elapsed = 0;
  let danger = 0;
  let dangerTarget = 0;
  const coldAmbient = new THREE.Color(0x17263c);
  const coldLamp = new THREE.Color(0x9aacc9);

  function applyHourMood(hour: number): void {
    currentHour = hour;
    isEvilHour = hour >= CONFIG.evilHour;

    if (isEvilHour) {
      ambient.color.copy(evilAmbientColor);
      ambient.intensity = 0.40;
      if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(0x160b13);
      }
    } else {
      // Subtle deepening from 12:00 a.m. -> 2:00 a.m.
      const t = Math.min(1, hour / Math.max(1, CONFIG.evilHour));
      ambient.color.copy(normalAmbientColor).lerp(new THREE.Color(0x12192b), t * 0.6);
      ambient.intensity = 0.34 - t * 0.05;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(0x0b101a);
      }
    }
  }

  if (options.subscribeToEvents !== false) {
    on('hourChanged', ({ hour }) => applyHourMood(hour));
    on('lightsRestored', () => { parkLightsOn = true; });
    on('puzzleSolved', ({ reward }) => { if (reward === 'power') parkLightsOn = true; });
  }

  applyHourMood(0);

  return {
    update(dt: number): void {
      if (dt <= 0) return;
      elapsed += dt;
      danger = THREE.MathUtils.damp(danger, dangerTarget, 1.8, dt);
      ambient.color.copy(isEvilHour ? evilAmbientColor : normalAmbientColor).lerp(coldAmbient, danger * 0.72);
      ambient.intensity = (isEvilHour ? 0.4 : 0.34) - danger * 0.045;

      for (const s of states) {
        if (s.mode === 'failing') {
          s.stutterTimer -= dt;
          if (s.stutterTimer <= 0) {
            const willDip = Math.random() < (isEvilHour ? 0.48 : 0.3);
            s.stutterDip = willDip ? 0.22 + Math.random() * 0.32 : 1.0;
            s.stutterTimer = willDip ? 0.06 + Math.random() * 0.14 : 0.55 + Math.random() * 1.9;
          }
        }

        const mult = computeFlickerMultiplier(
          elapsed,
          s.phase,
          s.speed,
          s.mode,
          isEvilHour,
          s.stutterDip,
        );
        s.light.intensity = parkLightsOn ? s.baseIntensity * mult * (1 - danger * 0.12) : 0;

        if (isEvilHour) {
          scratchColor.copy(s.baseColor).lerp(evilLampTint, 0.42);
        } else {
          scratchColor.copy(s.baseColor);
        }
        s.light.color.copy(scratchColor).lerp(coldLamp, danger * 0.38);
      }
    },

    setHour: applyHourMood,

    setDanger(value: number): void {
      dangerTarget = THREE.MathUtils.clamp(value, 0, 1);
    },

    setEvilHour(active: boolean): void {
      applyHourMood(active ? CONFIG.evilHour : 0);
    },

    getDebugInfo() {
      return {
        hour: currentHour,
        isEvilHour,
        lightCount: states.length,
        intensities: states.map(s => Number(s.light.intensity.toFixed(2))),
      };
    },
  };
}
