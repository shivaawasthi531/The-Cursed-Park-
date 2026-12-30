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

  on('playerCaught', playJumpscare);
  on('hourChanged', ({ hour }) => {
    evilHour = hour >= CONFIG.evilHour;
  });

  return {
    update(): void {},
    setMovement,
    playSwingCreak(): void {},
    playJumpscare,
    setMuted(muted: boolean): void {
      Howler.mute(muted);
    },
    isEvilHour(): boolean {
      return evilHour;
    },
  };
}
