import { Howl, Howler } from 'howler';
import { on } from '../shared/events';
import { CONFIG } from '../shared/config';
import type { Vec3 } from '../shared/types';
import backgroundMusicUrl from '../../backgroundmusic.mp3';
import intenseMusicUrl from '../../intense.mp3';
import payalAudioUrl from '../../payal.mp3';
import jumpscareAudioUrl from '../../jumpscare.mp3';

export const AUDIO_CONFIG = {
  carouselMaxRange: 16.0,
  payalMaxRange: 46.0,
  payalMinRange: 4.0,
  bgVolume: 0.22,
  intenseVolume: 0.38,
  payalMaxVolume: 1.0,
  payalGainBoost: 2.2,
  masterVolume: 0.85,
} as const;

export interface RideAudioState {
  carouselActive: boolean;
  carouselProximity: number;
  trainRunning: boolean;
}

export interface AudioFrameState {
  position: Vec3;
  forward: Vec3;
  running: boolean;
  crouching: boolean;
  hidden: boolean;
}

export interface GameAudio {
  update(ridesState: RideAudioState, dt?: number, frame?: AudioFrameState): void;
  setMovement(mode: 'idle' | 'crouch' | 'walk' | 'run'): void;
  setEntityAudio(distance: number, seesPlayer: boolean, dt?: number): void;
  playSwingCreak(): void;
  playJumpscare(): void;
  playGuardScare(): void;
  playWoodCrack(): void;
  playDoorCreak(): void;
  updateGuardAudio(guardPos: Vec3 | null | undefined, listenerPos: Vec3, dt: number): void;
  setMuted(muted: boolean): void;
  isEvilHour(): boolean;
}

const AUDIO_SETTINGS_KEY = 'cursedPark.audioSettings.v1';

export interface AudioSettings {
  volume: number;
  muted: boolean;
}

export function loadAudioSettings(): AudioSettings {
  const defaults: AudioSettings = { volume: AUDIO_CONFIG.masterVolume, muted: false };
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      volume: typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : defaults.volume,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return defaults;
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  const volume = Math.max(0, Math.min(1, settings.volume));
  const muted = Boolean(settings.muted);
  Howler.volume(volume);
  Howler.mute(muted);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ volume, muted }));
    }
  } catch {
    // Ignore storage errors.
  }
}

/** Audio is sourced only from the four supplied MP3 files. */
export function createAudio(): GameAudio {
  const initialSettings = loadAudioSettings();
  Howler.volume(initialSettings.volume);
  Howler.mute(initialSettings.muted);

  const backgroundMusic = new Howl({ src: [backgroundMusicUrl], loop: true, volume: AUDIO_CONFIG.bgVolume });
  const intenseMusic = new Howl({ src: [intenseMusicUrl], loop: true, volume: 0 });
  const payalLoop = new Howl({ src: [payalAudioUrl], loop: true, volume: 0 });
  const jumpscare = new Howl({ src: [jumpscareAudioUrl], volume: 0.85 });

  // Reusable noise buffer for crisp, randomized, breathing-free dirt/gravel footsteps.
  let stepNoiseBuffer: AudioBuffer | null = null;
  function playFootstep(mode: 'crouch' | 'walk' | 'run'): void {
    if (!started) return;
    const ctx = Howler.ctx;
    if (!ctx) return;
    if (!stepNoiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 0.14);
      stepNoiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = stepNoiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    const now = ctx.currentTime;
    const jitter = 0.88 + Math.random() * 0.24;

    // 1. Filtered gravel/dirt brush (short crisp envelope, no breathing loop)
    const src = ctx.createBufferSource();
    src.buffer = stepNoiseBuffer;
    src.playbackRate.value = jitter;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (mode === 'run' ? 680 : mode === 'walk' ? 540 : 380) * jitter;
    filter.Q.value = mode === 'run' ? 1.1 : 1.4;
    const nGain = ctx.createGain();
    const vol = mode === 'run' ? 0.24 : mode === 'walk' ? 0.14 : 0.05;
    const dur = mode === 'run' ? 0.11 : 0.095;
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(vol, now + 0.008);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(Howler.masterGain ?? ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);

    // 2. Subtle soft heel thud for grounded weight
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const baseFreq = (mode === 'run' ? 115 : 88) * jitter;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.075);
    const tGain = ctx.createGain();
    const thudVol = mode === 'run' ? 0.18 : mode === 'walk' ? 0.09 : 0.03;
    tGain.gain.setValueAtTime(0.0001, now);
    tGain.gain.linearRampToValueAtTime(thudVol, now + 0.006);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(tGain);
    tGain.connect(Howler.masterGain ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  // Web Audio boost node so payal.mp3 can cut clearly louder than other sounds (above Howler's 1.0 cap).
  let payalBoostGain: GainNode | null = null;
  let payalBoosted = false;
  const attachPayalBoost = () => {
    if (payalBoosted) return;
    try {
      const ctx = Howler.ctx;
      const sound = (payalLoop as unknown as { _sounds?: Array<{ _node?: GainNode }> })._sounds?.[0];
      const node = sound?._node;
      if (!ctx || !node || !Howler.masterGain) return;
      payalBoostGain = ctx.createGain();
      payalBoostGain.gain.value = 1;
      node.disconnect();
      node.connect(payalBoostGain);
      payalBoostGain.connect(Howler.masterGain);
      payalBoosted = true;
    } catch {
      // Fall back to standard Howler volume (0..1) if internal routing is unavailable.
    }
  };
  payalLoop.on('play', attachPayalBoost);

  let started = false;
  let evilHour = false;
  let movementMode: 'idle' | 'crouch' | 'walk' | 'run' = 'idle';
  let currentBgVol: number = AUDIO_CONFIG.bgVolume;
  let currentIntenseVol = 0;
  let currentPayalVol = 0;
  let intenseHoldTimer = 0;

  function ensureStarted(): void {
    if (started) return;
    started = true;
    backgroundMusic.play();
    intenseMusic.volume(0);
    intenseMusic.play();
    payalLoop.volume(0);
    payalLoop.play();
  }

  function setEntityAudio(distance: number, seesPlayer: boolean, dt = 1 / 60): void {
    if (!started) return;
    const step = Math.max(0.001, Math.min(dt, 0.25));

    // Payal (anklet bells): louder and audible earlier than other sounds; fades down cleanly with distance.
    const span = Math.max(0.001, AUDIO_CONFIG.payalMaxRange - AUDIO_CONFIG.payalMinRange);
    const linear = Number.isFinite(distance)
      ? Math.max(0, Math.min(1, 1 - (distance - AUDIO_CONFIG.payalMinRange) / span))
      : 0;
    const targetPayal = Math.pow(linear, 0.7) * AUDIO_CONFIG.payalMaxVolume;
    if (targetPayal > 0 && !payalLoop.playing() && payalLoop.state() === 'loaded') {
      payalLoop.play();
    }
    const payalLerp = 1 - Math.exp(-step * 12);
    currentPayalVol += (targetPayal - currentPayalVol) * payalLerp;
    if (currentPayalVol < 0.002 && targetPayal === 0) currentPayalVol = 0;
    payalLoop.volume(currentPayalVol);
    if (payalBoostGain) {
      payalBoostGain.gain.value = 1 + currentPayalVol * (AUDIO_CONFIG.payalGainBoost - 1);
    }

    // Intense chase music when entity sees/chases player; return smoothly to normal background music.
    if (seesPlayer) {
      intenseHoldTimer = 2.4;
    } else if (intenseHoldTimer > 0) {
      intenseHoldTimer = Math.max(0, intenseHoldTimer - step);
    }
    const intenseActive = seesPlayer || intenseHoldTimer > 0;
    const targetIntense = intenseActive ? AUDIO_CONFIG.intenseVolume : 0;
    const targetBg = intenseActive ? 0 : AUDIO_CONFIG.bgVolume;
    const musicRate = intenseActive ? 4.2 : 1.6;
    const musicLerp = 1 - Math.exp(-step * musicRate);

    currentIntenseVol += (targetIntense - currentIntenseVol) * musicLerp;
    currentBgVol += (targetBg - currentBgVol) * musicLerp;
    if (currentIntenseVol < 0.002 && targetIntense === 0) currentIntenseVol = 0;
    if (currentBgVol < 0.002 && targetBg === 0) currentBgVol = 0;

    intenseMusic.volume(currentIntenseVol);
    backgroundMusic.volume(currentBgVol);
  }

  function setMovement(mode: 'idle' | 'crouch' | 'walk' | 'run'): void {
    movementMode = mode;
  }

  on('playerStep', ({ mode }) => {
    if (movementMode === 'idle') return;
    playFootstep(mode);
  });

  if (typeof window !== 'undefined') {
    const unlock = () => ensureStarted();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  function playJumpscare(): void {
    ensureStarted();
    jumpscare.stop();
    jumpscare.play();
  }

  function playGuardScare(): void {
    ensureStarted();
    const context = Howler.ctx;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(190, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(54, context.currentTime + 0.48);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.22, context.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.52);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(); oscillator.stop(context.currentTime + 0.54);
  }

  function playWoodCrack(): void {
    ensureStarted();
    const context = Howler.ctx;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.16), context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i += 1) channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length) ** 3;
    const source = context.createBufferSource(); source.buffer = buffer;
    const gain = context.createGain(); gain.gain.value = 0.28;
    source.connect(gain); gain.connect(context.destination); source.start();
  }

  function playDoorCreak(): void {
    ensureStarted();
    const context = Howler.ctx;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.linearRampToValueAtTime(215, now + 0.18);
    osc.frequency.linearRampToValueAtTime(125, now + 0.36);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(gain); gain.connect(context.destination);
    osc.start(now); osc.stop(now + 0.4);
  }

  let guardCueTimer = 2.5;
  function updateGuardAudio(guardPos: Vec3 | null | undefined, listenerPos: Vec3, dt: number): void {
    if (!started || !guardPos || dt <= 0) return;
    const dist = Math.hypot(guardPos.x - listenerPos.x, guardPos.z - listenerPos.z);
    if (dist > 28) return;
    guardCueTimer -= dt;
    if (guardCueTimer > 0) return;
    guardCueTimer = 2.2 + Math.random() * 2.4;
    const context = Howler.ctx;
    const now = context.currentTime;
    const atten = Math.max(0.02, 1 - dist / 28);
    // Keys jingling (high metallic chimes) + faint radio static burst
    for (let k = 0; k < 3; k += 1) {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2400 + k * 530 + Math.random() * 300, now + k * 0.07);
      gain.gain.setValueAtTime(0.0001, now + k * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.022 * atten, now + k * 0.07 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + k * 0.07 + 0.08);
      osc.connect(gain); gain.connect(context.destination);
      osc.start(now + k * 0.07); osc.stop(now + k * 0.07 + 0.09);
    }
    const len = Math.floor(context.sampleRate * 0.22);
    const buf = context.createBuffer(1, len, context.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) ch[i] = (Math.random() * 2 - 1) * 0.4;
    const src = context.createBufferSource(); src.buffer = buf;
    const bp = context.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 3.5;
    const rg = context.createGain(); rg.gain.value = 0.035 * atten;
    src.connect(bp); bp.connect(rg); rg.connect(context.destination);
    src.start(now + 0.14);
  }

  on('playerCaught', ({ enemyId }) => enemyId === 'guard' ? playGuardScare() : playJumpscare());
  on('hourChanged', ({ hour }) => {
    evilHour = hour >= CONFIG.evilHour;
  });

  return {
    update(): void {},
    setMovement,
    setEntityAudio,
    playSwingCreak(): void {},
    playJumpscare,
    playGuardScare,
    playWoodCrack,
    playDoorCreak,
    updateGuardAudio,
    setMuted(muted: boolean): void {
      Howler.mute(muted);
    },
    isEvilHour(): boolean {
      return evilHour;
    },
  };
}
