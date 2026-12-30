import { Howl, Howler } from 'howler';
import { CONFIG } from '../shared/config';
import { on } from '../shared/events';
import { onEnemyProximity, type EnemyProximityPayload } from '../enemy/brain';
import { ENEMY_SENSE_CONFIG } from '../enemy/senses';
import { createFootsteps } from './footsteps';
import type { Vec3 } from '../shared/types';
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
  const backgroundMusic = new Howl({
    src: [backgroundMusicUrl],
    loop: true,
    volume: 0.32,
  });
  const walkLoop = new Howl({
    src: [walkAudioUrl],
    loop: true,
    volume: 0.2,
  });
  const runLoop = new Howl({
    src: [runAudioUrl],
    loop: true,
    volume: 0.26,
  });
  let movementMode: 'idle' | 'crouch' | 'walk' | 'run' = 'idle';

  // Weighty entity footfalls use their own damp grit and material-specific resonance.
  const makeEntityStep = (surface: 'grass' | 'stone' | 'wood', seed: number) => new Howl({
    src: [buildWavDataUri(0.34, (t, i) => {
      const impact = Math.exp(-t * (surface === 'stone' ? 11 : 8));
      const body = Math.sin(t * Math.PI * 2 * (surface === 'wood' ? 88 : surface === 'stone' ? 58 : 49)) * 0.42;
      const upper = Math.sin(t * Math.PI * 2 * (surface === 'wood' ? 172 : 112)) * Math.exp(-t * 13) * 0.11;
      const texture = noise(i * (surface === 'stone' ? 2.2 : 0.75), seed) * Math.exp(-t * (surface === 'stone' ? 23 : 13));
      return (body + upper + texture * (surface === 'stone' ? 0.22 : 0.16)) * impact;
    })],
    volume: 0,
    panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 23, rolloffFactor: 1.25,
  });
  const enemyStep = makeEntityStep('stone', 173);
  const enemyStepGrass = makeEntityStep('grass', 179);
  const enemyStepWood = makeEntityStep('wood', 181);

  // Eerie nail-scrape proximity loop (scales up as enemy closes in)
  const nailScrape = new Howl({
    src: [buildWavDataUri(1.4, (t, i) => {
      const env = 0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 1.4);
      const screech = Math.sin(t * 2 * Math.PI * (1480 + Math.sin(t * 9) * 190)) * 0.28;
      return (screech + noise(i, 1) * 0.14) * env;
    }, 11025, true)],
    loop: true,
    volume: 0,
    panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 20, rolloffFactor: 1.3,
  });

  // Jumpscare sting on playerCaught
  const jumpscare = new Howl({
    src: [jumpscareAudioUrl],
    loop: false,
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

  // Soft, broadband rain bed with a closed-loop swell to avoid audible loop seams.
  const rainAmbience = new Howl({
    src: [buildWavDataUri(3.2, (t, i) => {
      const wash = noise(i * 2.6, 17) * 0.16 + noise(i * 0.72, 29) * 0.1;
      const patter = Math.sin(t * Math.PI * 2 * 73 + noise(i, 3) * 0.5) * 0.025;
      return (wash + patter) * (0.82 + 0.18 * Math.sin(t * Math.PI * 2 * 0.37));
    }, 11025, true)],
    loop: true,
    volume: 0.2,
  });

  const windAmbience = new Howl({
    src: [buildWavDataUri(4.8, (t, i) => {
      const gust = 0.4 + 0.6 * Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 0.13)), 1.6);
      return (noise(i * 0.42, 103) * 0.42 + noise(i * 1.4, 107) * 0.14) * gust;
    }, 11025, true)],
    loop: true,
    volume: 0,
  });

  const insects = new Howl({
    src: [buildWavDataUri(3.6, (t, i) => {
      const cycle = (t % 0.34) / 0.34;
      const envelope = Math.pow(Math.max(0, Math.sin(Math.PI * cycle)), 3);
      const chirp = Math.sin(t * Math.PI * 2 * (2350 + 95 * Math.sin(t * 8)));
      return chirp * envelope * 0.13 + noise(i * 2.1, 109) * envelope * 0.012;
    }, 11025, true)],
    loop: true,
    volume: 0,
  });

  const playerBreathing = new Howl({
    src: [buildWavDataUri(3.0, (t, i) => {
      const phase = (t % 3.0) / 3.0;
      const inhale = Math.exp(-Math.pow((phase - 0.22) / 0.14, 2));
      const exhale = Math.exp(-Math.pow((phase - 0.68) / 0.2, 2));
      const envelope = inhale * 0.72 + exhale;
      return (noise(i * 0.74, 127) * 0.28 + noise(i * 1.9, 131) * 0.1) * envelope;
    }, 11025, true)],
    loop: true,
    volume: 0,
  });

  const heartbeat = new Howl({
    src: [buildWavDataUri(1.0, (t) => {
      const beatA = Math.exp(-Math.pow((t - 0.08) / 0.028, 2));
      const beatB = Math.exp(-Math.pow((t - 0.2) / 0.042, 2));
      return (Math.sin(t * Math.PI * 2 * 48) * beatA + Math.sin(t * Math.PI * 2 * 38) * beatB * 0.72) * 0.42;
    }, 11025, true)],
    loop: true,
    volume: 0,
  });

  const branchCreak = new Howl({
    src: [buildWavDataUri(0.95, (t, i) => {
      const bend = Math.sin(t * Math.PI * 2 * (490 - t * 245)) * 0.24;
      const grain = noise(i * 0.7, 137) * 0.11;
      const envelope = Math.pow(Math.sin(Math.PI * t / 0.95), 1.4);
      return (bend + grain) * envelope;
    })],
    volume: 0.22,
     panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 42, rolloffFactor: 1.45,
  });

  const distantAnimal = new Howl({
    src: [buildWavDataUri(1.9, (t, i) => {
      const env = Math.pow(Math.max(0, Math.sin(Math.PI * t / 1.9)), 1.3);
      const tone = Math.sin(t * Math.PI * 2 * (610 + 125 * Math.sin(t * 2.4)));
      return (tone * 0.24 + noise(i * 1.7, 139) * 0.035) * env;
    })],
    volume: 0.18,
     panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 58, rolloffFactor: 1.2,
  });

  const unexplainedNoise = new Howl({
    src: [buildWavDataUri(2.7, (t, i) => {
      const swell = Math.sin(Math.PI * Math.min(1, t / 2.7)) * Math.exp(-t * 0.22);
      const metal = Math.sin(t * Math.PI * 2 * (125 + 16 * Math.sin(t * 2.1))) * 0.25;
      return (metal + noise(i * 0.52, 149) * 0.22) * swell;
    })],
    volume: 0.16,
     panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 48, rolloffFactor: 1.5,
  });

  const distantCry = new Howl({
    src: [buildWavDataUri(3.5, (t, i) => {
      const envelope = Math.sin(Math.PI * t / 3.5) * (0.72 + 0.28 * Math.sin(t * 5.2));
      const wobble = 1 + 0.018 * Math.sin(t * 2 * Math.PI * 4.3);
      const voice = Math.sin(t * Math.PI * 2 * (390 - 72 * t) * wobble) * 0.2 +
        Math.sin(t * Math.PI * 2 * (590 - 108 * t) * wobble) * 0.08;
      return (voice + noise(i * 0.8, 151) * 0.12) * envelope;
    })],
    volume: 0.14,
     panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 50, rolloffFactor: 1.4,
  });

  const distantLaugh = new Howl({
    src: [buildWavDataUri(2.25, (t, i) => {
      const syllable = Math.max(0, Math.sin((t * 3.1 + 0.08) * Math.PI * 2));
      const envelope = Math.pow(syllable, 2) * Math.exp(-t * 0.25);
      const voice = Math.sin(t * Math.PI * 2 * (245 + 38 * Math.sin(t * 11))) * 0.2;
      return (voice + noise(i * 1.3, 157) * 0.16) * envelope;
    })],
    volume: 0.12,
     panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 42, rolloffFactor: 1.55,
  });

  const entityBreath = new Howl({
    src: [buildWavDataUri(1.8, (t, i) => {
      const envelope = Math.sin(Math.PI * t / 1.8);
      return (noise(i * 0.44, 163) * 0.2 + noise(i * 1.5, 167) * 0.08) * envelope;
    })],
    volume: 0.12,
     panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 18, rolloffFactor: 1.8,
  });

  const distantThunder = new Howl({
    src: [buildWavDataUri(4.2, (t, i) => {
      const fade = (1 - Math.exp(-t * 4.5)) * Math.exp(-t * 0.62);
      const rumble = noise(i * 0.52, 41) * 0.52 + Math.sin(t * Math.PI * 2 * (34 + 5 * Math.sin(t * 1.7))) * 0.34;
      const distantCrack = noise(i * 2.2, 53) * Math.exp(-t * 2.7) * 0.12;
      return (rumble + distantCrack) * fade * 0.48;
    })],
    volume: 0.28,
    panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 48, rolloffFactor: 1.35,
  });

  const waterDrip = new Howl({
    src: [buildWavDataUri(0.38, (t, i) => {
      const pitch = 920 - t * 1580;
      const envelope = Math.exp(-t * 12) * Math.min(1, t * 90);
      return (Math.sin(t * Math.PI * 2 * pitch) * 0.64 + noise(i * 1.8, 61) * 0.14) * envelope;
    })],
    volume: 0.09,
    panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 48, rolloffFactor: 1.35,
  });

  const puddleSplash = new Howl({
    src: [buildWavDataUri(0.24, (t, i) => {
      const envelope = Math.exp(-t * 17) * Math.min(1, t * 100);
      const plop = Math.sin(t * Math.PI * 2 * (210 - t * 500)) * 0.38;
      return (plop + noise(i * 1.5, 79) * 0.28) * envelope;
    })],
    volume: 0.13,
    panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 48, rolloffFactor: 1.35,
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
    panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 38, rolloffFactor: 1.35,
  });

  let started = false;
  let muted = false;
  let reverbConnected = false;
  let evilHour = false;
  let lastLevels: EnemyAudioLevels = computeEnemyAudioLevels(999, false);
  let thunderTimer = 28 + Math.random() * 32;
  let dripTimer = 4 + Math.random() * 8;
  let branchTimer = 8 + Math.random() * 18;
  let animalTimer = 38 + Math.random() * 48;
  let unexplainedTimer = 52 + Math.random() * 65;
  let whisperTimer = 24 + Math.random() * 28;
  let closeStepTimer = 16 + Math.random() * 24;
  let silenceTimer = 48 + Math.random() * 65;
  let silenceRemaining = 0;
  let voiceBusyUntil = 0;
  let lastEnemyDistance = 999;
  let lastEnemyPosition: Vec3 = { x: 0, y: 0, z: 0 };
  let previousEnemyState = 'patrol';
  let listenerPosition: Vec3 = { x: 0, y: 0, z: 0 };
  let listenerForward: Vec3 = { x: 0, y: 0, z: -1 };
  let currentFrame: AudioFrameState | undefined;
  const phrases = [
    'I can see you...', 'Why are you hiding?', 'Do not leave me...',
    'Come closer...', 'I know you are here...', 'You came back...', 'Do not turn around...',
  ];
  let availableVoices: SpeechSynthesisVoice[] = [];
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    availableVoices = window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      availableVoices = window.speechSynthesis.getVoices();
    });
  }

  const voiceFiles = [
    '/audio/entity/whisper_01.ogg', '/audio/entity/whisper_02.ogg',
    '/audio/entity/whisper_03.ogg', '/audio/entity/whisper_04.ogg',
    '/audio/entity/whisper_05.ogg', '/audio/entity/whisper_06.ogg',
    '/audio/entity/whisper_07.ogg', '/audio/entity/crying_distant.ogg',
    '/audio/entity/laughter_distorted.ogg', '/audio/entity/entity_breathing.ogg',
    '/audio/entity/scream_chase.ogg',
  ];
  const voiceAssets = new Map<string, Howl>();
  let voiceLoadStarted = false;
  async function loadVoiceAssets(): Promise<void> {
    if (voiceLoadStarted || typeof fetch === 'undefined') return;
    voiceLoadStarted = true;
    await Promise.all(voiceFiles.map(async path => {
      try {
        const response = await fetch(path, { method: 'HEAD' });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) return;
        voiceAssets.set(path.split('/').pop()!, new Howl({
          src: [path], volume: 0,
           panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 48, rolloffFactor: 1.4,
        }));
      } catch { /* optional recorded voice pack */ }
    }));
  }

  function playAt(sound: Howl, position: Vec3, volume: number, rate = 1): void {
    sound.rate(rate);
    const id = sound.play();
    sound.volume(volume, id);
    sound.pos(position.x, position.y, position.z, id);
  }

  function nearbyPoint(minDistance: number, maxDistance: number, behind = false): Vec3 {
    const angle = Math.random() * Math.PI * 2;
    const forwardX = listenerForward.x, forwardZ = listenerForward.z;
    const rightX = -forwardZ, rightZ = forwardX;
    const distance = minDistance + Math.random() * (maxDistance - minDistance);
    const side = behind ? (Math.random() < 0.5 ? -0.38 : 0.38) : Math.sin(angle);
    const along = behind ? -0.94 : Math.cos(angle);
    const length = Math.hypot(forwardX, forwardZ) || 1;
    return {
      x: listenerPosition.x + (forwardX / length * along + rightX * side) * distance,
      y: listenerPosition.y * 0.38,
      z: listenerPosition.z + (forwardZ / length * along + rightZ * side) * distance,
    };
  }

  function speakWhisper(text: string, position: Vec3, distance: number): void {
    if (muted) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now < voiceBusyUntil) return;
    const recorded = voiceAssets.get('whisper_0' + (1 + Math.floor(Math.random() * 7)) + '.ogg');
    if (recorded) {
      playAt(recorded, position, Math.max(0.025, 0.24 / (1 + distance * 0.13)), 0.82 + Math.random() * 0.12);
      voiceBusyUntil = now + 4200;
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || availableVoices.length === 0) return;
    const utterance = new SpeechSynthesisUtterance(text);
    const femaleVoice = availableVoices.find(voice => /female|zira|samantha|hazel|susan|karen|victoria|ava|salli|joanna/i.test(voice.name));
    utterance.voice = femaleVoice ?? availableVoices.find(voice => /^en/i.test(voice.lang)) ?? availableVoices[0];
    utterance.lang = utterance.voice.lang || 'en-US';
    utterance.rate = 0.68 + Math.random() * 0.1;
    utterance.pitch = 0.52 + Math.random() * 0.15;
    utterance.volume = Math.max(0.08, Math.min(0.46, 0.42 / (1 + distance * 0.12)));
    window.speechSynthesis.speak(utterance);
    voiceBusyUntil = now + Math.max(2600, text.length * 102);
  }

  function speakScream(position: Vec3, distance: number): void {
    if (muted) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now < voiceBusyUntil) return;
    const recorded = voiceAssets.get('scream_chase.ogg');
    if (recorded) {
      playAt(recorded, position, 0.34 / (1 + distance * 0.08), 0.9 + Math.random() * 0.14);
      voiceBusyUntil = now + 3600;
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && availableVoices.length > 0) {
      const utterance = new SpeechSynthesisUtterance('Aah!');
      utterance.voice = availableVoices.find(voice => /female|zira|samantha|hazel|susan|karen|victoria|ava|salli|joanna/i.test(voice.name)) ?? availableVoices[0];
      utterance.rate = 1.08;
      utterance.pitch = 1.3;
      utterance.volume = 0.55;
      window.speechSynthesis.speak(utterance);
    } else {
      playAt(voiceAssets.get('scream_chase.ogg') ?? distantCry, position, 0.3 / (1 + distance * 0.08), 1.22 + Math.random() * 0.16);
    }
    voiceBusyUntil = now + 3000;
  }

  function connectParkReverb(): void {
    if (reverbConnected || !Howler.ctx || !Howler.masterGain) return;
    try {
      const context = Howler.ctx;
      const master = Howler.masterGain;
      const dry = context.createGain();
      const wet = context.createGain();
      const convolver = context.createConvolver();
      const length = Math.floor(context.sampleRate * 1.15);
      const impulse = context.createBuffer(2, length, context.sampleRate);
      for (let channel = 0; channel < 2; channel += 1) {
        const data = impulse.getChannelData(channel);
        for (let i = 0; i < length; i += 1) {
          const t = i / length;
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * 0.28;
        }
      }
      convolver.buffer = impulse;
      convolver.normalize = true;
      dry.gain.value = 0.92;
      wet.gain.value = 0.075;
      master.disconnect();
      master.connect(dry);
      dry.connect(context.destination);
      master.connect(convolver);
      convolver.connect(wet);
      wet.connect(context.destination);
      reverbConnected = true;
    } catch (error) {
      console.warn('Park reverb unavailable; continuing with dry positional audio', error);
    }
  }

  function ensureStarted(): void {
    if (started) return;
    started = true;
    connectParkReverb();
    backgroundMusic.play();
    ambience.play();
    rainAmbience.play();
    windAmbience.play();
    insects.play();
    playerBreathing.play();
    heartbeat.play();
    nailScrape.play();
    carouselMusic.play();
    trainRumble.play();
    if (movementMode === 'walk') walkLoop.play();
    else if (movementMode === 'run') runLoop.play();
    void loadVoiceAssets();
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

  on('playerStep', ({ position, mode }) => {
    if (started) footsteps.play(position, mode, listenerPosition, listenerForward);
  });

  on('waterSplash', ({ position, source }) => {
    if (!started) return;
    playAt(puddleSplash, position, source === 'player' ? 0.15 : 0.09, 0.9 + Math.random() * 0.2);
  });

  // Jumpscare sting on catch.
  function playJumpscare(): void {
    ensureStarted();
    ambience.volume(0.08);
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
    lastEnemyDistance = p.distance;
    lastEnemyPosition = p.position;
    nailScrape.volume(levels.nailScrapeVolume * (p.state === 'chase' ? 0.75 : 1));
    nailScrape.pos(p.position.x, p.position.y, p.position.z);
    if (!started) { previousEnemyState = p.state; return; }
    // Irregular footfall gaps are intentional; the entity can stop without warning.
    if (p.stepped && levels.enemyStepVolume > 0.025 && Math.random() > (p.state === 'chase' ? 0.08 : 0.18)) {
      const surface = Math.abs(p.position.x) < 2.2 || Math.abs(p.position.z) < 2.2 ? 'stone'
        : CONFIG.houses.some(h => Math.abs(p.position.x - h.x) < h.w / 2 && Math.abs(p.position.z - h.z) < h.d / 2) ? 'wood' : 'grass';
      const footfall = surface === 'stone' ? enemyStep : surface === 'wood' ? enemyStepWood : enemyStepGrass;
      playAt(footfall, p.position, levels.enemyStepVolume * (surface === 'wood' ? 0.52 : 0.62), surface === 'wood' ? 0.68 + Math.random() * 0.12 : 0.78 + Math.random() * 0.14);
    }
    if (p.state === 'chase' && previousEnemyState !== 'chase' && Math.random() < 0.09 && p.distance < 13) {
      const scream = voiceAssets.get('scream_chase.ogg');
      if (scream) playAt(scream, p.position, 0.26, 0.9);
      else speakScream(p.position, p.distance);
    }
    previousEnemyState = p.state;
  });

  return {
    update(ridesState: RideAudioState, dt = 1 / 60, frame?: AudioFrameState): void {
      if (!started) return;
      if (frame) {
        currentFrame = frame;
        listenerPosition = frame.position;
        listenerForward = frame.forward;
        Howler.pos(frame.position.x, frame.position.y, frame.position.z);
        Howler.orientation(frame.forward.x, frame.forward.y, frame.forward.z, 0, 1, 0);
      }
      const danger = Math.max(0, Math.min(1, 1 - lastEnemyDistance / 17));
      windAmbience.volume(silenceRemaining > 0 ? 0.009 : 0.055 + danger * 0.018);
      insects.volume(silenceRemaining > 0 ? 0.004 : 0.028);
      const breathVolume = currentFrame?.hidden ? 0.008
        : currentFrame?.crouching ? 0.018
        : currentFrame?.running ? 0.115
        : 0.042 + danger * 0.025;
      playerBreathing.volume(breathVolume);
      heartbeat.volume(danger > 0.12 ? danger * 0.12 : 0);

      thunderTimer -= dt;
      dripTimer -= dt;
      if (thunderTimer <= 0) {
        playAt(distantThunder, nearbyPoint(42, 70), 0.18 + Math.random() * 0.12, 0.85 + Math.random() * 0.2);
        thunderTimer = 42 + Math.random() * 68;
      }
      if (dripTimer <= 0) {
        const position = nearbyPoint(3, 10);
        playAt(waterDrip, position, 0.07 + Math.random() * 0.035, 0.88 + Math.random() * 0.24);
        dripTimer = 8 + Math.random() * 15;
      }

      branchTimer -= dt;
      if (branchTimer <= 0) {
        playAt(branchCreak, nearbyPoint(8, 20), 0.12 + Math.random() * 0.1, 0.82 + Math.random() * 0.34);
        branchTimer = 14 + Math.random() * 28;
      }
      animalTimer -= dt;
      if (animalTimer <= 0) {
        playAt(distantAnimal, nearbyPoint(24, 46), 0.11 + Math.random() * 0.08, 0.84 + Math.random() * 0.28);
        animalTimer = 48 + Math.random() * 92;
      }
      unexplainedTimer -= dt;
      if (unexplainedTimer <= 0) {
        const position = nearbyPoint(15, 36, Math.random() < 0.45);
        const sound = Math.random() < 0.5 ? (voiceAssets.get('crying_distant.ogg') ?? distantCry) : unexplainedNoise;
        playAt(sound, position, 0.08 + Math.random() * 0.075, 0.78 + Math.random() * 0.32);
        unexplainedTimer = 55 + Math.random() * 110;
      }
      whisperTimer -= dt;
      if (whisperTimer <= 0) {
        if (lastEnemyDistance < 34 && lastEnemyDistance > 5) {
          speakWhisper(phrases[Math.floor(Math.random() * phrases.length)], lastEnemyPosition, lastEnemyDistance);
          if (Math.random() < 0.22) playAt(voiceAssets.get('entity_breathing.ogg') ?? entityBreath, lastEnemyPosition, 0.1, 0.88 + Math.random() * 0.18);
        } else if (Math.random() < 0.28) {
          playAt(voiceAssets.get('laughter_distorted.ogg') ?? distantLaugh, nearbyPoint(12, 30, Math.random() < 0.6), 0.08 + Math.random() * 0.05, 0.72 + Math.random() * 0.3);
        }
        whisperTimer = 26 + Math.random() * 48;
      }
      closeStepTimer -= dt;
      if (closeStepTimer <= 0) {
        if (lastEnemyDistance > 12 && currentFrame && !currentFrame.hidden) {
          playAt(enemyStepGrass, nearbyPoint(1.4, 2.8, true), 0.14 + Math.random() * 0.05, 0.72 + Math.random() * 0.2);
        }
        closeStepTimer = 24 + Math.random() * 36;
      }

      silenceTimer -= dt;
      if (silenceTimer <= 0 && silenceRemaining <= 0) {
        silenceRemaining = 1.6 + Math.random() * 2.8;
        ambience.volume(0.025);
        rainAmbience.volume(0.035);
        silenceTimer = 58 + Math.random() * 100;
      }
      if (silenceRemaining > 0) {
        silenceRemaining = Math.max(0, silenceRemaining - dt);
        if (silenceRemaining === 0) {
          ambience.volume(evilHour ? 0.38 : 0.18);
          rainAmbience.volume(0.2);
        }
      }
      if (currentFrame?.running && danger > 0.42 && Math.random() < dt * 0.08) {
        playAt(voiceAssets.get('crying_distant.ogg') ?? distantCry, nearbyPoint(7, 18, true), 0.09, 0.88 + Math.random() * 0.16);
      }
      const carouselVol = ridesState.carouselActive
        ? Math.max(0, Math.min(0.65, ridesState.carouselProximity * 0.65))
        : 0;
      carouselMusic.volume(carouselVol);
      trainRumble.volume(ridesState.trainRunning ? 0.55 : 0);
    },

    setMovement,

    playSwingCreak(): void {
      if (!started) return;
      playAt(swingCreak, nearbyPoint(9, 22), 0.22, 0.82 + Math.random() * 0.32);
    },

    playJumpscare,

    setMuted(value: boolean): void {
      muted = value;
      Howler.mute(value);
      if (value && typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    },

    isEvilHour(): boolean {
      return evilHour;
    },

    getLastLevels(): EnemyAudioLevels {
      return lastLevels;
    },
  };
}
