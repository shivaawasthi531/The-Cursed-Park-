import { Howler } from 'howler';
import { CONFIG } from '../shared/config';
import type { Vec3 } from '../shared/types';

type Surface = 'grass' | 'stone' | 'wood';
type StepMode = 'crouch' | 'walk' | 'run';

const SAMPLE_RATE = 22050;
const VARIANTS = 6;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function surfaceAt(position: Vec3): Surface {
  if (CONFIG.houses.some(house =>
    Math.abs(position.x - house.x) <= house.w / 2 &&
    Math.abs(position.z - house.z) <= house.d / 2)) return 'wood';
  return Math.abs(position.x) < 2 || Math.abs(position.z) < 2 ? 'stone' : 'grass';
}

// ---------------------------------------------------------------------------
// Horror-grade DSP helpers (all operate on the deterministic random stream)
// ---------------------------------------------------------------------------

/** One-pole lowpass over white noise. */
function makeLP(cutoff: number) {
  let y = 0;
  return (w: number): number => {
    y += cutoff * (w - y);
    return y;
  };
}

/** One-pole highpass over white noise (complement of LP). */
function makeHP(cutoff: number) {
  const lp = makeLP(cutoff);
  return (w: number): number => w - lp(w);
}

/** Bandpass = HP(LP(x)) — gives wind/grass/stone-grit character. */
function makeBP(lpCut: number, hpCut: number) {
  const lp = makeLP(lpCut);
  const hp = makeHP(hpCut);
  return (w: number): number => hp(lp(w));
}

/** Soft saturation — adds tape/analog warmth and tames peaks. */
function saturate(x: number, drive = 1.5): number {
  return Math.tanh(x * drive) / Math.tanh(drive);
}

/**
 * Hollow-box resonator: two coupled formants.
 * Used for wood — gives the "walking on a hollow stage" tone.
 */
function hollowBox(t: number, f1: number, f2: number, decay: number): number {
  const a = Math.sin(t * Math.PI * 2 * f1) * Math.exp(-t * decay);
  const b = Math.sin(t * Math.PI * 2 * f2) * Math.exp(-t * decay * 1.4) * 0.55;
  // Cross-modulation for that "cavity" feel
  return a + b + Math.sin(t * Math.PI * 2 * (f1 + f2) * 0.5) * Math.exp(-t * decay * 2) * 0.25;
}

/**
 * Grit burst — short broadband crackle with a moving bandpass.
 * Sounds like gravel / dry leaves / stone chips under a boot.
 */
function gritBurst(i: number, sampleRate: number, startT: number, duration: number, centreHz: number): number {
  const t = i / sampleRate;
  if (t < startT || t > startT + duration) return 0;
  const localT = t - startT;
  const env = Math.exp(-localT * (duration > 0.05 ? 40 : 80));
  // Moving bandpass: sweep down slightly for a "crunch" feel
  const sweep = centreHz * (1 - localT * 4);
  const lp = makeLP(Math.min(0.9, sweep / (sampleRate * 0.5)));
  const hp = makeHP(Math.max(0.01, (sweep * 0.4) / (sampleRate * 0.5)));
  const w = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  const white = (w - Math.floor(w)) * 2 - 1;
  return hp(lp(white)) * env;
}

// ---------------------------------------------------------------------------
// Sample synthesis
// ---------------------------------------------------------------------------

function makeSample(random: () => number, surface: Surface, toe: boolean): Float32Array<ArrayBuffer> {
  // Heel is short and punchy; toe is longer and softer.
  const duration = toe ? 0.11 : 0.16;
  const samples = new Float32Array(Math.floor(duration * SAMPLE_RATE));

  // Per-variant randomization — every sample is unique.
  const variant = 0.92 + random() * 0.16;
  const bodyHz = surface === 'wood'
    ? 128 + random() * 22
    : surface === 'stone'
      ? 340 + random() * 140
      : 68 + random() * 26;

  // Wood: occasional rotten-plank creak (the signature "haunted house" detail)
  const creak = surface === 'wood' && random() < 0.14;
  const creakStart = 0.03 + random() * 0.04;
  const creakHz = 620 + random() * 260;
  const creakDur = 0.03 + random() * 0.02;

  // Stone: sharp chip crack on heel only
  const chip = surface === 'stone' && !toe && random() < 0.55;
  const chipStart = 0.008 + random() * 0.012;

  // Grass: continuous rustle bed that isn't just noise
  const rustleCentre = 1400 + random() * 600;

  // Band-split noise beds (stateful — must be created per-sample, not per-iteration)
  const lpBody = makeLP(surface === 'grass' ? 0.08 : surface === 'stone' ? 0.14 : 0.1);
  const bpGrit = makeBP(
    surface === 'stone' ? 0.55 : 0.35,
    surface === 'grass' ? 0.02 : 0.06,
  );
  const hpAir = makeHP(0.18);

  // Envelope constants per surface
  const decay = surface === 'grass' ? 26 : surface === 'stone' ? 22 : 19;
  const attackTime = surface === 'stone' ? 0.0015 : surface === 'wood' ? 0.004 : 0.008;

  for (let i = 0; i < samples.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const white = random() * 2 - 1;

    // --- Envelope ---
    const attack = Math.min(1, t / attackTime);
    const env = Math.exp(-t * decay);

    // --- Surface body ---
    let body = 0;
    let grit = 0;
    let air = 0;

    if (surface === 'wood') {
      // Hollow box resonance + knock transient
      const f1 = bodyHz;
      const f2 = 290 + variant * 22;
      body = hollowBox(t, f1, f2, 17) * 0.55;
      // Sharp knock at t=0
      body += Math.sin(t * Math.PI * 2 * f1 * 2.2) * Math.exp(-t * 55) * 0.5;
      // Rotten plank creak
      if (creak && t >= creakStart && t <= creakStart + creakDur) {
        const localT = t - creakStart;
        const creakEnv = Math.sin(Math.PI * localT / creakDur);
        // Stick-slip: pitch drops as the plank binds
        const pitch = creakHz * (1 - localT * 6);
        body += Math.sin(t * Math.PI * 2 * pitch) * creakEnv * 0.09;
        body += Math.sin(t * Math.PI * 2 * pitch * 1.5) * creakEnv * 0.04;
      }
      grit = bpGrit(white) * Math.exp(-t * 28) * 0.22;
    } else if (surface === 'stone') {
      // Low thud + bright chip crack + gravel grit
      body = Math.sin(t * Math.PI * 2 * bodyHz) * Math.exp(-t * 16) * 0.42;
      body += lpBody(white) * Math.exp(-t * 30) * 0.35; // low thud bed
      if (chip && t >= chipStart && t <= chipStart + 0.02) {
        const localT = t - chipStart;
        const chipEnv = Math.exp(-localT * 90);
        const chipHz = 1800 + random() * 900;
        body += Math.sin(t * Math.PI * 2 * chipHz) * chipEnv * 0.28;
      }
      grit = bpGrit(white) * Math.exp(-t * 38) * 0.32;
      air = hpAir(white) * Math.exp(-t * 60) * 0.14;
    } else {
      // Grass: soft body thump + wide rustle bed
      body = Math.sin(t * Math.PI * 2 * bodyHz) * 0.22 + lpBody(white) * 0.3;
      // Continuous rustle (not a burst) — envelope is slower
      const rustleEnv = Math.sin(Math.PI * Math.min(1, t / (toe ? 0.11 : 0.16)));
      // Bandpass around rustleCentre using a simple 2-pole
      const lpR = makeLP(Math.min(0.9, rustleCentre / (SAMPLE_RATE * 0.5)));
      const hpR = makeHP(Math.max(0.01, (rustleCentre * 0.45) / (SAMPLE_RATE * 0.5)));
      const rustle = hpR(lpR(white));
      grit = rustle * rustleEnv * (toe ? 0.36 : 0.28);
      air = hpAir(white) * Math.exp(-t * 40) * 0.08;
    }

    // --- Toe is softer and duller than heel ---
    const toeScale = toe ? 0.52 : 1;
    const toeDull = toe ? 0.72 : 1; // toe has less high end

    const mixed = body * toeScale + (grit + air) * toeDull;
    // Saturation gives it a "recorded" feel instead of a pure-sine "generated" one
    const shaped = saturate(mixed * (0.9 + variant * 0.1), surface === 'stone' ? 1.8 : 1.4);
    samples[i] = shaped * env * attack * toeScale;
  }

  return samples;
}

// ---------------------------------------------------------------------------
// Cloth rustle (shoulder/hip movement) — bandpass-shaped, slow envelope
// ---------------------------------------------------------------------------

function makeClothSample(random: () => number): Float32Array<ArrayBuffer> {
  const length = Math.floor(SAMPLE_RATE * 0.22);
  const samples = new Float32Array(length);
  const lp = makeLP(0.35);
  const hp = makeHP(0.04);
  const lp2 = makeLP(0.6);
  const hp2 = makeHP(0.09);
  for (let i = 0; i < length; i += 1) {
    const t = i / SAMPLE_RATE;
    const white = random() * 2 - 1;
    // Two-band cloth: soft low body + higher rustle
    const low = hp(lp(white)) * 0.5;
    const high = hp2(lp2(white)) * 0.3;
    // Double-humped envelope — like fabric sliding then settling
    const env = Math.pow(Math.sin(Math.PI * t / 0.22), 1.5);
    samples[i] = (low + high) * env * 0.22;
  }
  return samples;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function createFootsteps() {
  const random = seededRandom(0x51de5eed);
  const lastVariant: Record<Surface, number> = { grass: -1, stone: -1, wood: -1 };
  let left = false;
  let cachedContext: AudioContext | null = null;
  let buffers: Record<Surface, Array<{ heel: AudioBuffer; toe: AudioBuffer }>> | null = null;
  let clothBuffer: AudioBuffer | null = null;

  function makeBuffer(context: AudioContext, samples: Float32Array<ArrayBuffer>): AudioBuffer {
    const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    return buffer;
  }

  function prepare(context: AudioContext): void {
    if (buffers && cachedContext === context) return;
    cachedContext = context;
    buffers = { grass: [], stone: [], wood: [] };
    for (const surface of ['grass', 'stone', 'wood'] as const) {
      for (let i = 0; i < VARIANTS; i += 1) {
        buffers[surface].push({
          heel: makeBuffer(context, makeSample(random, surface, false)),
          toe: makeBuffer(context, makeSample(random, surface, true)),
        });
      }
    }
    clothBuffer = makeBuffer(context, makeClothSample(random));
  }

  function trigger(
    context: AudioContext,
    buffer: AudioBuffer,
    mode: StepMode,
    gainValue: number,
    rate: number,
    panValue: number,
    delay = 0,
  ): void {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const panner = context.createStereoPanner();
    const gain = context.createGain();

    source.buffer = buffer;
    // Slight per-step pitch variation (0.94–1.06) — real steps are never identical
    source.playbackRate.value = rate;

    // Per-step randomized lowpass so consecutive steps never share a tone
    filter.type = 'lowpass';
    const baseCut = mode === 'crouch' ? 900 : mode === 'run' ? 7200 : 5600;
    filter.frequency.value = baseCut * (0.92 + random() * 0.16);
    filter.Q.value = 0.7;

    panner.pan.value = panValue;
    gain.gain.value = gainValue;

    source.connect(filter).connect(panner).connect(gain).connect(Howler.masterGain);
    source.start(context.currentTime + delay);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      panner.disconnect();
      gain.disconnect();
    };
  }

  return {
    play(
      position: Vec3,
      mode: StepMode,
      listenerPosition?: Vec3,
      listenerForward?: Vec3,
    ): void {
      const context = Howler.ctx;
      if (!context || !Howler.masterGain) return;
      prepare(context);
      if (context.state === 'suspended') {
        void context.resume().catch(error => console.warn('Unable to resume footsteps audio context', error));
      }
      if (!buffers || !clothBuffer) return;

      const surface = surfaceAt(position);

      // Pick a variant different from the last one on this surface
      let variant = Math.floor(random() * VARIANTS);
      if (variant === lastVariant[surface]) {
        variant = (variant + 1 + Math.floor(random() * (VARIANTS - 1))) % VARIANTS;
      }
      lastVariant[surface] = variant;
      const selected = buffers[surface][variant];

      // Per-step variation
      const rate = 0.94 + random() * 0.12;
      const gain = (0.85 + random() * 0.3) *
        (mode === 'run' ? 0.8 : mode === 'crouch' ? 0.55 : 0.68);

      // Alternating left/right foot pan
      left = !left;
      let pan = (left ? -1 : 1) * (0.03 + random() * 0.09);
      let distanceGain = 1;
      if (listenerPosition && listenerForward) {
        const dx = position.x - listenerPosition.x;
        const dz = position.z - listenerPosition.z;
        const distance = Math.hypot(dx, dz);
        const rightX = -listenerForward.z;
        const rightZ = listenerForward.x;
        pan += distance > 0.001 ? (dx * rightX + dz * rightZ) / distance * 0.72 : 0;
        distanceGain = 1 / (1 + distance * 0.11);
      }
      pan = Math.max(-1, Math.min(1, pan));

      // Heel impact
      trigger(context, selected.heel, mode, gain * distanceGain, rate, pan);

      // Toe roll — slightly delayed, softer, duller
      const toeDelay = mode === 'run' ? 0.05 + random() * 0.012 : 0.065 + random() * 0.022;
      trigger(
        context,
        selected.toe,
        mode,
        gain * 0.58 * distanceGain,
        rate * (0.99 + random() * 0.02),
        pan,
        toeDelay,
      );

      // Cloth rustle on walk/run (not crouch — you're being careful)
      if (mode !== 'crouch') {
        trigger(
          context,
          clothBuffer,
          mode,
          gain * 0.24 * distanceGain,
          0.96 + random() * 0.08,
          pan,
          mode === 'run' ? 0.01 : 0.02,
        );
      }
    },
  };
}