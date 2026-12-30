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

function makeSample(random: () => number, surface: Surface, toe: boolean): Float32Array<ArrayBuffer> {
  const duration = toe ? 0.085 : 0.12;
  const samples = new Float32Array(Math.floor(duration * SAMPLE_RATE));
  let lowNoise = 0;
  const variant = 0.92 + random() * 0.16;
  const bodyHz = surface === 'wood' ? 140 + random() * 18 : surface === 'stone' ? 380 + random() * 130 : 72 + random() * 24;
  const creak = surface === 'wood' && random() < 0.08;
  const creakStart = 0.035 + random() * 0.035;
  const creakHz = 680 + random() * 210;
  for (let i = 0; i < samples.length; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / (surface === 'stone' ? 0.0018 : 0.007));
    const envelope = Math.exp(-t * (surface === 'grass' ? 30 : 24));
    const white = random() * 2 - 1;
    lowNoise = lowNoise * 0.82 + white * 0.18;
    let body: number;
    if (surface === 'wood') {
      body = Math.sin(t * Math.PI * 2 * bodyHz) * 0.52 +
        Math.sin(t * Math.PI * 2 * (310 + variant * 17)) * 0.22;
      if (creak && t >= creakStart && t <= creakStart + 0.025) {
        body += Math.sin(t * Math.PI * 2 * creakHz) * 0.08 * Math.sin(Math.PI * (t - creakStart) / 0.025);
      }
    } else if (surface === 'stone') {
      body = Math.sin(t * Math.PI * 2 * bodyHz) * Math.exp(-t * 15) * 0.32;
    } else {
      body = Math.sin(t * Math.PI * 2 * bodyHz) * 0.18 + lowNoise * 0.3;
    }
    const grit = surface === 'stone' ? white * Math.exp(-t * 42) * 0.18 : lowNoise * Math.exp(-t * 19) * 0.2;
    samples[i] = (body + grit) * envelope * attack * (toe ? 0.48 : 1);
  }
  return samples;
}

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
      for (let i = 0; i < VARIANTS; i++) {
        buffers[surface].push({
          heel: makeBuffer(context, makeSample(random, surface, false)),
          toe: makeBuffer(context, makeSample(random, surface, true)),
        });
      }
    }
    const rustle: Float32Array<ArrayBuffer> = new Float32Array(Math.floor(SAMPLE_RATE * 0.2));
    let filtered = 0;
    for (let i = 0; i < rustle.length; i++) {
      filtered = filtered * 0.9 + (random() * 2 - 1) * 0.1;
      const envelope = Math.sin(Math.PI * i / rustle.length);
      rustle[i] = filtered * envelope * 0.18;
    }
    clothBuffer = makeBuffer(context, rustle);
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
    source.playbackRate.value = rate;
    filter.type = 'lowpass';
    filter.frequency.value = mode === 'crouch' ? 1150 : 6800;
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
    play(position: Vec3, mode: StepMode, listenerPosition?: Vec3, listenerForward?: Vec3): void {
      const context = Howler.ctx;
      if (!context || !Howler.masterGain) return;
      prepare(context);
      if (context.state === 'suspended') {
        void context.resume().catch(error => console.warn('Unable to resume footsteps audio context', error));
      }
      if (!buffers || !clothBuffer) return;

      const surface = surfaceAt(position);
      let variant = Math.floor(random() * VARIANTS);
      if (variant === lastVariant[surface]) variant = (variant + 1 + Math.floor(random() * (VARIANTS - 1))) % VARIANTS;
      lastVariant[surface] = variant;
      const selected = buffers[surface][variant];
      const rate = 0.94 + random() * 0.12;
      const gain = (0.85 + random() * 0.3) * (mode === 'run' ? 0.8 : mode === 'crouch' ? 0.55 : 0.68);
      left = !left;
      let pan = (left ? -1 : 1) * (0.03 + random() * 0.09);
      let distanceGain = 1;
      if (listenerPosition && listenerForward) {
        const dx = position.x - listenerPosition.x, dz = position.z - listenerPosition.z;
        const distance = Math.hypot(dx, dz);
        const rightX = -listenerForward.z, rightZ = listenerForward.x;
        pan += distance > 0.001 ? (dx * rightX + dz * rightZ) / distance * 0.72 : 0;
        distanceGain = 1 / (1 + distance * 0.11);
      }
      pan = Math.max(-1, Math.min(1, pan));
      trigger(context, selected.heel, mode, gain * distanceGain, rate, pan);
      const toeDelay = mode === 'run' ? 0.055 : 0.07 + random() * 0.02;
      trigger(context, selected.toe, mode, gain * 0.58 * distanceGain, rate * (0.99 + random() * 0.02), pan, toeDelay);

      if (mode !== 'crouch') trigger(context, clothBuffer, mode, gain * 0.22 * distanceGain, 0.98 + random() * 0.04, pan);
    },
  };
}
