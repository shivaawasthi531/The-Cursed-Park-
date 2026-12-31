import { Howl, Howler } from 'howler';
import { on } from '../shared/events';
import { CONFIG } from '../shared/config';
import type { Vec3 } from '../shared/types';
import backgroundMusicUrl from '../../backgroundmusic.mp3';
import jumpscareAudioUrl from '../../jumpscare.mp3';
import walkAudioUrl from '../../walk.mp3.mp3';
import runAudioUrl from '../../run.mp3';

export const AUDIO_CONFIG = {
  carouselMaxRange: 16.0,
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
  playSwingCreak(): void;
  playJumpscare(): void;
  playGuardScare(): void;
  playWoodCrack(): void;
  playDoorCreak(): void;
  updateGuardAudio(guardPos: Vec3 | null | undefined, listenerPos: Vec3, dt: number): void;
  setMuted(muted: boolean): void;
  isEvilHour(): boolean;
}

/** Audio is sourced only from the four supplied MP3 files. */
export function createAudio(): GameAudio {
  Howler.volume(AUDIO_CONFIG.masterVolume);

  const backgroundMusic = new Howl({ src: [backgroundMusicUrl], loop: true, volume: 0.32 });
  const jumpscare = new Howl({ src: [jumpscareAudioUrl], volume: 0.95 });
  const walkLoop = new Howl({ src: [walkAudioUrl], loop: true, volume: 0.55 });
  const runLoop = new Howl({ src: [runAudioUrl], loop: true, volume: 0.7 });

  let started = false;
  let evilHour = false;
  let movementMode: 'idle' | 'crouch' | 'walk' | 'run' = 'idle';
  function ensureStarted(): void {
    if (started) return;
    started = true;
    backgroundMusic.play();
    if (movementMode === 'walk') walkLoop.play();
    if (movementMode === 'run') runLoop.play();
  }

  function setMovement(mode: 'idle' | 'crouch' | 'walk' | 'run'): void {
    if (mode === movementMode) return;
    movementMode = mode;
    walkLoop.stop();
    runLoop.stop();
    if (!started) return;
    if (mode === 'walk') walkLoop.play();
    if (mode === 'run') runLoop.play();
  }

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
