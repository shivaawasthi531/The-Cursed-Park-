import { Howl, Howler } from 'howler';
import { CONFIG } from '../shared/config';
import { on } from '../shared/events';
import { onEnemyProximity, type EnemyProximityPayload } from '../enemy/brain';
import { ENEMY_SENSE_CONFIG } from '../enemy/senses';
import { createFootsteps } from './footsteps';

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

/**
 * Generates tiny, 100% ORIGINAL synthesized WAV data URLs (kept well under 8 MB total).
 * TEMP/TODO: Swap these procedural placeholders with final compressed original .ogg/.mp3
 * files once final audio assets are recorded.
 */
function buildWavDataUri(
  durationSeconds: number,
  sampleAt: (t: number, i: number, total: number) => number,
  sampleRate = 11025,
  smoothLoop = false,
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

  const fadeSamples = Math.min(Math.floor(sampleRate * 0.012), Math.floor(total / 2));
  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const fadeIn = smoothLoop ? Math.sin(Math.PI * 0.5 * Math.min(1, i / fadeSamples)) : 1;
    const fadeOut = smoothLoop ? Math.sin(Math.PI * 0.5 * Math.min(1, (total - 1 - i) / fadeSamples)) : 1;
    const sample = sampleAt(t, i, total) * Math.min(fadeIn, fadeOut);
    const magnitude = Math.abs(sample);
    const v = magnitude <= 0.92
      ? sample
      : Math.sign(sample) * (0.92 + 0.08 * Math.tanh((magnitude - 0.92) / 0.08));
    view.setInt16(44 + i * 2, v * 0x7fff, true);
  }

  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

function noiseHash(i: number, seed: number): number {
  const value = Math.sin(i * 12.9898 + 78.233 + seed * 31.71) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

function noise(i: number, seed: number): number {
  const position = i / 4;
  const sample = Math.floor(position);
  const fraction = position - sample;
  const blend = fraction * fraction * (3 - 2 * fraction);
  return noiseHash(sample, seed) * (1 - blend) + noiseHash(sample + 1, seed) * blend;
}

export interface RideAudioState {
  carouselActive: boolean;
  carouselProximity: number; // 0..1
  trainRunning: boolean;
}

export interface GameAudio {
  update(ridesState: RideAudioState): void;
  playSwingCreak(): void;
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

  const footsteps = createFootsteps();

  // Entity heavy footstep (player hears it coming inside playerHearingRange)
  const enemyStep = new Howl({
    src: [buildWavDataUri(0.28, (t) => Math.sin(t * 2 * Math.PI * (68 - t * 90)) * Math.exp(-t * 10) * 0.9)],
    volume: 0.8,
  });

  // Eerie nail-scrape proximity loop (scales up as enemy closes in)
  const nailScrape = new Howl({
    src: [buildWavDataUri(1.4, (t, i) => {
      const env = 0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 1.4);
      const screech = Math.sin(t * 2 * Math.PI * (1480 + Math.sin(t * 9) * 190)) * 0.28;
      return (screech + noise(i, 1) * 0.14) * env;
    }, 11025, true)],
    loop: true,
    volume: 0,
  });

  // Jumpscare sting on playerCaught
  const jumpscare = new Howl({
    src: [buildWavDataUri(0.85, (t, i) => {
      const env = Math.exp(-t * 2.4);
      const chord = Math.sin(t * 2 * Math.PI * 220) + Math.sin(t * 2 * Math.PI * 311) + Math.sin(t * 2 * Math.PI * 659);
      return (chord * 0.28 + noise(i, 2) * 0.35) * env;
    })],
    volume: 0.95,
  });

  // Dark night ambience drone loop
  const ambience = new Howl({
    src: [buildWavDataUri(3.0, (t, i) => {
      const drone = Math.sin(t * 2 * Math.PI * 48) * 0.32 + Math.sin(t * 2 * Math.PI * 72.5) * 0.18;
      const wind = noise(i, 3) * 0.08 * (0.6 + 0.4 * Math.sin(t * 2 * Math.PI * 0.5));
      return drone + wind;
    }, 11025, true)],
    loop: true,
    volume: 0.18,
  });

  // Evil hour sting at 3:00 a.m.
  const evilHourSting = new Howl({
    src: [buildWavDataUri(1.6, (t) => {
      const bell = Math.sin(t * 2 * Math.PI * 110) * Math.exp(-t * 1.6) + Math.sin(t * 2 * Math.PI * 155.6) * Math.exp(-t * 2.2);
      return bell * 0.55;
    })],
    volume: 0.8,
  });

  // Carousel haunting music-box loop (masks player footstep noise)
  const carouselMusic = new Howl({
    src: [buildWavDataUri(2.4, (t) => {
      const notes = [392, 466, 523, 466, 392, 349, 311, 349];
      const idx = Math.floor((t / 2.4) * notes.length) % notes.length;
      const localT = (t % 0.3);
      return Math.sin(t * 2 * Math.PI * notes[idx]) * Math.exp(-localT * 6.5) * 0.45;
    }, 11025, true)],
    loop: true,
    volume: 0,
  });

  // Toy train rumble loop
  const trainRumble = new Howl({
    src: [buildWavDataUri(0.9, (t, i) => {
      const chug = 0.45 + 0.55 * Math.abs(Math.sin(t * 2 * Math.PI * 3.3));
      return (Math.sin(t * 2 * Math.PI * 82) * 0.45 + noise(i, 4) * 0.25) * chug;
    }, 11025, true)],
    loop: true,
    volume: 0,
  });

  // Metallic swing chain creak
  const swingCreak = new Howl({
    src: [buildWavDataUri(0.55, (t, i) => {
      const pitch = 780 - t * 320 + Math.sin(t * 18) * 35;
      return (Math.sin(t * 2 * Math.PI * pitch) * 0.45 + noise(i, 5) * 0.1) * Math.sin((Math.PI * t) / 0.55);
    })],
    volume: 0.45,
  });

  let started = false;
  let evilHour = false;
  let lastLevels: EnemyAudioLevels = computeEnemyAudioLevels(999, false);

  function ensureStarted(): void {
    if (started) return;
    started = true;
    ambience.play();
    nailScrape.play();
    carouselMusic.play();
    trainRumble.play();
  }

  // Unlock Howler audio cleanly on first user interaction.
  if (typeof window !== 'undefined') {
    const unlock = () => ensureStarted();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  on('playerStep', ({ position, mode }) => {
    if (started) footsteps.play(position, mode);
  });

  // Jumpscare sting on catch.
  on('playerCaught', () => {
    ensureStarted();
    ambience.volume(0.08);
    nailScrape.volume(0);
    jumpscare.play();
  });

  // Ambient shift & ominous sting at evil hour (3:00 a.m.).
  on('hourChanged', ({ hour }) => {
    const wasEvil = evilHour;
    evilHour = hour >= CONFIG.evilHour;
    if (evilHour && !wasEvil) {
      ensureStarted();
      evilHourSting.play();
      ambience.volume(0.38);
      ambience.rate(0.88);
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

    playSwingCreak(): void {
      if (!started) return;
      swingCreak.play();
    },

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
