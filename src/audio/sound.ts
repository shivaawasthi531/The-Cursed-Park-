import { Howl, Howler } from 'howler';
import { CONFIG } from '../shared/config';
import { on } from '../shared/events';
import { onEnemyProximity, type EnemyProximityPayload } from '../enemy/brain';
import { ENEMY_SENSE_CONFIG } from '../enemy/senses';
import backgroundMusicUrl from '../../backgroundmusic.mp3';
import jumpscareAudioUrl from '../../jumpscare.mp3';
import walkAudioUrl from '../../walk.mp3.mp3';
import runAudioUrl from '../../run.mp3';

/**
 * Hearing asymmetry tuning:
 * - Entity hears player footsteps MUCH farther than player can hear entity footsteps.
 *   (Entity: 14.0m normal / 22.4m evil hour; Player ear: 11.0m normal / 15.0m evil hour)
 */
export const AUDIO_CONFIG = {
  playerHearEntityRange: 11.0,
  playerHearEntityEvilRange: 15.0,
  nailScrapeMaxRange: 18.0,
  carouselMaxRange: 16.0,
  masterVolume: 0.85,
} as const;

export interface EnemyAudioLevels {
  nailScrapeVolume: number;
  enemyStepVolume: number;
  playerHearingRange: number;
  entityHearingRange: number;
}

/**
 * Pure attenuation helper (also verified in headless tests).
 * Ensures nail-scrape and entity footsteps grow louder as distance decreases,
 * while keeping the entity's hearing range strictly greater than the player's.
 */
export function computeEnemyAudioLevels(distance: number, isEvilHour: boolean): EnemyAudioLevels {
  const playerHearingRange = isEvilHour
    ? AUDIO_CONFIG.playerHearEntityEvilRange
    : AUDIO_CONFIG.playerHearEntityRange;
  const entityHearingRange = isEvilHour
    ? ENEMY_SENSE_CONFIG.hearingBaseRange * ENEMY_SENSE_CONFIG.evilHourHearingMultiplier
    : ENEMY_SENSE_CONFIG.hearingBaseRange;

  const scrapeT = Math.max(0, Math.min(1, 1 - distance / AUDIO_CONFIG.nailScrapeMaxRange));
  const stepT = Math.max(0, Math.min(1, 1 - distance / playerHearingRange));

  return {
    nailScrapeVolume: Number((scrapeT * scrapeT * 0.85).toFixed(3)),
    enemyStepVolume: Number((stepT * 0.9).toFixed(3)),
    playerHearingRange,
    entityHearingRange,
  };
}

// ---------------------------------------------------------------------------
// WAV synthesis (kept well under 8 MB total). TEMP/TODO: swap for final
// compressed original .ogg/.mp3 assets once recorded.
// ---------------------------------------------------------------------------

function buildWavDataUri(
  durationSeconds: number,
  sampleAt: (t: number, i: number, total: number) => number,
  sampleRate = 11025,
): string {
  const total = Math.max(1, Math.floor(durationSeconds * sampleRate));
  const dataBytes = total * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const v = Math.max(-1, Math.min(1, sampleAt(t, i, total)));
    view.setInt16(44 + i * 2, v * 0x7fff, true);
  }

  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

// Deterministic pseudo-noise (keeps generated audio consistent & tiny).
function noise(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

// ---------------------------------------------------------------------------
// Horror DSP helpers
// ---------------------------------------------------------------------------

/** One-pole lowpass over the deterministic noise stream. Produces wind/dirt/grit. */
function makeLP(cutoff: number) {
  let y = 0;
  return (i: number): number => {
    y += cutoff * (noise(i) - y);
    return y;
  };
}

/** Two-pole resonant-ish lowpass (cascaded) — gives a rounder, "body" tone. */
function makeLP2(cutoff: number) {
  const a = makeLP(cutoff);
  const b = makeLP(cutoff);
  return (i: number): number => b(i) + a(i) * 0; // placeholder to keep API simple
}

/** Inharmonic partial cluster — the foundation of "wrong" horror tones. */
function inharmonic(t: number, base: number, partials: number[]): number {
  let s = 0;
  for (let k = 0; k < partials.length; k += 1) {
    s += Math.sin(t * 2 * Math.PI * base * partials[k]) / (k + 1);
  }
  return s / partials.length;
}

/** Slow random-walk LFO. Produces irregularity so loops never sound mechanical. */
function makeDrift(rate: number, seed = 0) {
  let v = 0;
  return (t: number): number => {
    v += rate * (Math.sin(t * 0.7 + seed) * Math.sin(t * 1.3 + seed * 2) - v);
    return v;
  };
}

/** Soft-clip / saturation — adds warmth and "tape" character. */
function saturate(x: number, drive = 1.5): number {
  return Math.tanh(x * drive) / Math.tanh(drive);
}

/** Cheap formant-ish filter: boosts a moving band to mimic a throat/vowel. */
function formant(t: number, f0: number, centre: number, q: number): number {
  const x = Math.sin(t * 2 * Math.PI * f0);
  const c = Math.exp(-Math.pow((f0 - centre) / q, 2));
  return x * c;
}

export interface RideAudioState {
  carouselActive: boolean;
  carouselProximity: number; // 0..1
  trainRunning: boolean;
}

export interface GameAudio {
  update(ridesState: RideAudioState): void;
  setMovement(mode: 'idle' | 'crouch' | 'walk' | 'run'): void;
  playSwingCreak(): void;
  playJumpscare(): void;
  setMuted(muted: boolean): void;
  isEvilHour(): boolean;
  getLastLevels(): EnemyAudioLevels;
}

/**
 * Howler.js audio system for "The Cursed Park".
 * Driven strictly by the shared event bus + `onEnemyProximity` + ride state flags.
 * Zero direct imports of M1 code.
 */
export function createAudio(): GameAudio {
  Howler.volume(AUDIO_CONFIG.masterVolume);

  // -------------------------------------------------------------------------
  // Player footsteps
  // -------------------------------------------------------------------------

  // Crouch: soft dirt scuff, low energy, no clear impact.
  const stepCrouch = new Howl({
    src: [buildWavDataUri(0.18, (t, i, n) => {
      const lp = makeLP(0.1);
      const dirt = lp(i) * 0.7;
      const thump = Math.sin(t * 2 * Math.PI * 52) * Math.exp(-t * 42) * 0.45;
      const env = Math.sin((Math.PI * i) / n);
      return (dirt + thump) * env * 0.35;
    })],
    volume: 0.3,
  });

  const walkLoop = new Howl({
    src: [walkAudioUrl],
    loop: true,
    volume: 0.55,
  });
  const runLoop = new Howl({
    src: [runAudioUrl],
    loop: true,
    volume: 0.7,
  });

  // -------------------------------------------------------------------------
  // Entity footsteps — sub-bass thump + wet squelch + throat growl.
  // This is the "oh god it's close" sound.
  // -------------------------------------------------------------------------
  const enemyStep = new Howl({
    src: [buildWavDataUri(0.55, (t, i) => {
      const lp = makeLP(0.09);
      const squelch = lp(i) * 0.55;
      // Sub-bass drop (you feel it more than hear it)
      const sub = Math.sin(t * 2 * Math.PI * (46 - t * 30)) * Math.exp(-t * 9) * 1.1;
      // Wet thud — short broadband burst
      const thud = noise(i) * Math.exp(-t * 55) * 0.5;
      // Throat growl — formant-swept inharmonic cluster
      const growl = formant(t, 92 + Math.sin(t * 11) * 6, 320, 120) * Math.exp(-t * 5) * 0.6;
      return saturate(sub + squelch + thud + growl, 1.8) * 0.8;
    })],
    volume: 0.85,
  });

  // -------------------------------------------------------------------------
  // Nail-scrape proximity loop — resonant metallic screech.
  // Slow drift keeps the loop from sounding mechanical.
  // -------------------------------------------------------------------------
  const nailScrape = new Howl({
    src: [buildWavDataUri(2.8, (t, i) => {
      const drift = makeDrift(0.35, 1.7)(t);
      const lp = makeLP(0.5);
      // Inharmonic metal partials (not a musical chord — deliberately ugly)
      const metal = inharmonic(
        t + drift * 0.02,
        1180 + drift * 90,
        [1, 1.41, 2.07, 2.83, 3.61, 4.37],
      );
      // High-frequency friction noise
      const friction = lp(i) * 0.35 * (0.6 + 0.4 * Math.sin(t * 2 * Math.PI * 0.9));
      // Slow breathing swell
      const env = 0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 0.36 + drift * 2);
      // Occasional "catch" — a sharp bite when the nail hits a groove
      const bite = Math.exp(-Math.pow((t % 1.4) * 10 - 3, 2)) * Math.sin(t * 2 * Math.PI * 2400) * 0.3;
      return saturate((metal * 0.5 + friction + bite) * env, 1.4);
    })],
    loop: true,
    volume: 0,
  });

  // -------------------------------------------------------------------------
  // Jumpscare sting plays once when the bench shadow appears or the player is caught.
  // -------------------------------------------------------------------------
  const jumpscare = new Howl({
    src: [jumpscareAudioUrl],
    loop: false,
    volume: 0.95,
  });

  // -------------------------------------------------------------------------
  // Night ambience — detuned drone + wind bed + distant creaks.
  // -------------------------------------------------------------------------
  const ambience = new Howl({
    src: [buildWavDataUri(6.0, (t, i) => {
      const drift = makeDrift(0.12, 4.2)(t);
      const lpWind = makeLP(0.04);
      const lpRumble = makeLP(0.02);
      // Detuned low drone (beating = unease)
      const drone =
        Math.sin(t * 2 * Math.PI * 47.5) * 0.32 +
        Math.sin(t * 2 * Math.PI * 48.7 + drift * 0.5) * 0.28 +
        Math.sin(t * 2 * Math.PI * 71.3 + drift) * 0.14;
      // Wind bed with slow gusts
      const gust = 0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 0.11 + drift * 1.3);
      const wind = lpWind(i) * 0.5 * gust;
      // Sub rumble
      const rumble = lpRumble(i) * 0.35;
      // Distant creak every ~4s
      const creakPhase = (t % 4.3) / 4.3;
      const creak = creakPhase < 0.08
        ? Math.sin(t * 2 * Math.PI * 310) * Math.sin(creakPhase * Math.PI * 12.5) * 0.08
        : 0;
      return saturate(drone * 0.5 + wind + rumble + creak, 1.2) * 0.9;
    })],
    loop: true,
    volume: 0.22,
  });

  // -------------------------------------------------------------------------
  // Evil hour sting — dissonant church bell + sub swell.
  // -------------------------------------------------------------------------
  const evilHourSting = new Howl({
    src: [buildWavDataUri(2.2, (t) => {
      // Bell partials (inharmonic, not a musical major/minor)
      const bell = inharmonic(t, 98, [0.5, 1, 1.2, 1.5, 2, 2.66, 3.01, 4.17]);
      const envBell = Math.exp(-t * 1.1);
      // Sub swell underneath
      const sub = Math.sin(t * 2 * Math.PI * 36) * Math.exp(-t * 0.8) * 0.7;
      // Metallic shimmer
      const shimmer = Math.sin(t * 2 * Math.PI * 1234) * Math.exp(-t * 3.5) * 0.08;
      return saturate(bell * envBell * 0.7 + sub + shimmer, 1.5) * 0.85;
    })],
    volume: 0.85,
  });

  // -------------------------------------------------------------------------
  // Carousel music-box — detuned, warbling, wrong.
  // -------------------------------------------------------------------------
  const carouselMusic = new Howl({
    src: [buildWavDataUri(4.8, (t) => {
      const drift = makeDrift(0.4, 9.1)(t);
      // Minor-key, slightly detuned notes (A minor-ish, flattened)
      const notes = [392, 466.16, 523.25, 466.16, 392, 349.23, 311.13, 349.23];
      const noteLen = 0.6;
      const idx = Math.floor(t / noteLen) % notes.length;
      const localT = t % noteLen;
      // Slight detune via drift — makes it sound broken
      const f = notes[idx] * (1 + drift * 0.006);
      // Music-box tine: fundamental + inharmonic 2nd partial
      const tine =
        Math.sin(t * 2 * Math.PI * f) * Math.exp(-localT * 7) +
        Math.sin(t * 2 * Math.PI * f * 2.76) * Math.exp(-localT * 14) * 0.35;
      // Wobble from warped mechanism
      const wobble = 1 + 0.15 * Math.sin(t * 2 * Math.PI * 1.7 + drift * 3);
      return saturate(tine * wobble * 0.5, 1.2);
    })],
    loop: true,
    volume: 0,
  });

  // -------------------------------------------------------------------------
  // Toy train — chugging rumble with metallic clatter.
  // -------------------------------------------------------------------------
  const trainRumble = new Howl({
    src: [buildWavDataUri(1.6, (t, i) => {
      const lp = makeLP(0.08);
      const chugPhase = (t * 3.3) % 1;
      const chug = Math.exp(-chugPhase * 6) * 0.9 + 0.1;
      // Low engine rumble
      const engine = Math.sin(t * 2 * Math.PI * 58 + Math.sin(t * 9) * 4) * 0.5;
      // Wheel clatter
      const clatter = lp(i) * 0.4 * chug;
      // Rail screech
      const screech = Math.sin(t * 2 * Math.PI * 1870 + Math.sin(t * 23) * 40) * 0.06 * chug;
      return saturate((engine + clatter + screech) * chug, 1.3) * 0.6;
    })],
    loop: true,
    volume: 0,
  });

  // -------------------------------------------------------------------------
  // Swing chain creak — rusty hinge.
  // -------------------------------------------------------------------------
  const swingCreak = new Howl({
    src: [buildWavDataUri(0.75, (t, i) => {
      // Stick-slip friction: pitch sweeps down as the hinge binds
      const pitch = 820 - t * 480 + Math.sin(t * 22) * 45;
      const lp = makeLP(0.35);
      const metal = Math.sin(t * 2 * Math.PI * pitch) * 0.4
        + Math.sin(t * 2 * Math.PI * pitch * 1.5) * 0.15;
      const friction = lp(i) * 0.25;
      const env = Math.sin((Math.PI * t) / 0.75);
      return saturate((metal + friction) * env, 1.4) * 0.5;
    })],
    volume: 0.45,
  });

  const backgroundMusic = new Howl({
    src: [backgroundMusicUrl],
    loop: true,
    volume: 0.32,
  });

  // -------------------------------------------------------------------------
  // Wiring
  // -------------------------------------------------------------------------

  let started = false;
  let movementMode: 'idle' | 'crouch' | 'walk' | 'run' = 'idle';
  let evilHour = false;
  let lastLevels: EnemyAudioLevels = computeEnemyAudioLevels(999, false);

  function ensureStarted(): void {
    if (started) return;
    started = true;
    backgroundMusic.play();
    ambience.play();
    nailScrape.play();
    carouselMusic.play();
    trainRumble.play();
    if (movementMode === 'walk') walkLoop.play();
    else if (movementMode === 'run') runLoop.play();
  }

  function setMovement(mode: 'idle' | 'crouch' | 'walk' | 'run'): void {
    if (mode === movementMode) return;
    movementMode = mode;
    walkLoop.stop();
    runLoop.stop();
    if (!started) return;
    if (mode === 'walk') walkLoop.play();
    else if (mode === 'run') runLoop.play();
  }

  // Unlock Howler audio cleanly on first user interaction.
  if (typeof window !== 'undefined') {
    const unlock = () => ensureStarted();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  // Crouch scuffs are brief; walk/run sounds are continuous movement loops.
  on('playerNoise', ({ loudness }) => {
    if (!started) return;
    if (loudness <= 0.15) stepCrouch.play();
  });

  function playJumpscare(): void {
    ensureStarted();
    ambience.volume(0.06);
    nailScrape.volume(0);
    jumpscare.stop();
    jumpscare.play();
  }

  on('playerCaught', playJumpscare);

  // Ambient shift & ominous sting at evil hour (3:00 a.m.).
  on('hourChanged', ({ hour }) => {
    const wasEvil = evilHour;
    evilHour = hour >= CONFIG.evilHour;
    if (evilHour && !wasEvil) {
      ensureStarted();
      evilHourSting.play();
      ambience.volume(0.42);
      ambience.rate(0.82);
    } else if (!evilHour) {
      ambience.volume(0.18 + hour * 0.04);
    }
  });

  // Entity footsteps + nail-scraping proximity cue (decoupled from M1).
  onEnemyProximity((p: EnemyProximityPayload) => {
    const levels = computeEnemyAudioLevels(p.distance, p.isEvilHour);
    lastLevels = levels;
    if (!started) return;
    nailScrape.volume(levels.nailScrapeVolume);
    // Slight rate wobble on the scrape loop when very close = extra dread
    if (levels.nailScrapeVolume > 0.5) {
      nailScrape.rate(0.94 + Math.sin(Date.now() * 0.0013) * 0.04);
    }
    if (p.stepped && levels.enemyStepVolume > 0.03) {
      enemyStep.volume(levels.enemyStepVolume);
      enemyStep.play();
    }
  });

  return {
    update(ridesState: RideAudioState): void {
      if (!started) return;
      const carouselVol = ridesState.carouselActive
        ? Math.max(0, Math.min(0.65, ridesState.carouselProximity * 0.65))
        : 0;
      carouselMusic.volume(carouselVol);
      trainRumble.volume(ridesState.trainRunning ? 0.55 : 0);
    },

    setMovement,

    playSwingCreak(): void {
      if (!started) return;
      swingCreak.play();
    },

    playJumpscare,

    setMuted(muted: boolean): void {
      Howler.mute(muted);
    },

    isEvilHour(): boolean {
      return evilHour;
    },

    getLastLevels(): EnemyAudioLevels {
      return lastLevels;
    },
  };
}