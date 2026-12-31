import { CONFIG } from '../shared/config';
import { emit } from '../shared/events';

export interface ClockOptions {
  /** Real seconds per 1 in-game hour before evil hour (default: 120s -> 6 min for 12->3). */
  hourSeconds?: number;
  /** Real seconds for the final intense evil hour 3->4 (default: 240s -> 4 min). */
  evilHourSeconds?: number;
  /** Hour at which evil hour starts (default: CONFIG.evilHour = 3). */
  evilHour?: number;
  /** End hour that triggers `timeUp` (default: CONFIG.endHour = 4). */
  endHour?: number;
  /** Playback speed multiplier (1 = real time). */
  timeScale?: number;
  /** Optional custom emitters for isolated unit tests. */
  emitHourChanged?: (hour: number) => void;
  emitTimeUp?: () => void;
}

export function formatHour(hourFloat: number): string {
  const totalMinutes = Math.max(0, Math.floor(hourFloat * 60 + 1e-6));
  const rawHour = Math.floor(totalMinutes / 60);
  // Display in 10-minute increments (12:00, 12:10, 12:20, ... 4:00).
  const minutes = Math.floor((totalMinutes % 60) / 10) * 10;
  const displayHour = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return `${displayHour}:${minutes.toString().padStart(2, '0')} a.m.`;
}

/**
 * Night Clock for "The Cursed Park" (12:00 a.m. -> 4:00 a.m., 10 real minutes total):
 * - 12:00 a.m. -> 3:00 a.m. takes 6 real minutes (120s per game hour)
 * - 3:00 a.m. -> 4:00 a.m. takes 4 real minutes (240s — the intense final hour)
 *
 * Emits via shared event bus (`src/shared/events.ts`):
 * - `hourChanged` with `{ hour }` on each hour boundary (1, 2, 3, 4)
 * - `timeUp` with `{}` at 4:00 a.m.
 */
export class GameClock {
  private readonly hourSeconds: number;
  private readonly evilHourSeconds: number;
  private readonly evilHour: number;
  private readonly endHour: number;
  private readonly emitHourChanged: (hour: number) => void;
  private readonly emitTimeUp: () => void;

  private elapsedRealSeconds = 0;
  private currentHourFloat = 0;
  private lastEmittedHour = 0;
  private timeScale: number;
  private paused = false;
  private finished = false;

  constructor(options: ClockOptions = {}) {
    this.hourSeconds = options.hourSeconds ?? 120;
    this.evilHourSeconds = options.evilHourSeconds ?? 240;
    this.evilHour = options.evilHour ?? CONFIG.evilHour;
    this.endHour = options.endHour ?? CONFIG.endHour;
    this.timeScale = options.timeScale ?? 1;
    this.emitHourChanged = options.emitHourChanged ?? (hour => emit('hourChanged', { hour }));
    this.emitTimeUp = options.emitTimeUp ?? (() => emit('timeUp', {}));
  }

  private getEvilStartElapsed(): number {
    return this.evilHour * this.hourSeconds;
  }

  private getTotalDuration(): number {
    const evilSpan = Math.max(0, this.endHour - this.evilHour);
    return this.getEvilStartElapsed() + evilSpan * this.evilHourSeconds;
  }

  private elapsedToHour(elapsed: number): number {
    const evilStart = this.getEvilStartElapsed();
    if (elapsed <= evilStart) return elapsed / this.hourSeconds;
    return this.evilHour + (elapsed - evilStart) / this.evilHourSeconds;
  }

  private hourToElapsed(hour: number): number {
    if (hour <= this.evilHour) return hour * this.hourSeconds;
    return this.getEvilStartElapsed() + (hour - this.evilHour) * this.evilHourSeconds;
  }

  update(realDeltaSeconds: number): void {
    if (this.paused || this.finished || realDeltaSeconds <= 0) return;

    this.elapsedRealSeconds += realDeltaSeconds * this.timeScale;
    const maxElapsed = this.getTotalDuration();
    if (this.elapsedRealSeconds >= maxElapsed) {
      this.elapsedRealSeconds = maxElapsed;
    }

    this.currentHourFloat = this.elapsedToHour(this.elapsedRealSeconds);

    const newIntHour = Math.floor(this.currentHourFloat + 1e-9);
    while (this.lastEmittedHour < newIntHour && this.lastEmittedHour < this.endHour) {
      this.lastEmittedHour += 1;
      this.emitHourChanged(this.lastEmittedHour);
    }

    if (this.elapsedRealSeconds >= maxElapsed && !this.finished) {
      this.finished = true;
      this.emitTimeUp();
    }
  }

  reset(): void {
    this.elapsedRealSeconds = 0;
    this.currentHourFloat = 0;
    this.lastEmittedHour = 0;
    this.finished = false;
  }

  /** Jump forward (or reset and jump) to a specific hour for testing. */
  jumpToHour(targetHour: number): void {
    const clamped = Math.max(0, Math.min(this.endHour, targetHour));
    if (clamped < this.currentHourFloat) this.reset();
    const targetElapsed = this.hourToElapsed(clamped);
    const needed = Math.max(0, targetElapsed - this.elapsedRealSeconds);
    const prevPaused = this.paused;
    const prevScale = this.timeScale;
    this.paused = false;
    this.timeScale = 1;
    this.update(needed);
    this.paused = prevPaused;
    this.timeScale = prevScale;
  }

  setTimeScale(scale: number): void {
    this.timeScale = Math.max(0, scale);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  getHour(): number {
    return Math.min(this.endHour, Math.floor(this.currentHourFloat + 1e-9));
  }

  getHourFloat(): number {
    return this.currentHourFloat;
  }

  getFormattedTime(): string {
    return formatHour(this.currentHourFloat);
  }

  getProgress(): number {
    return Math.min(1, Math.max(0, this.currentHourFloat / this.endHour));
  }

  /** True starting at 3:00 a.m. (evil hour). */
  isEvilHour(): boolean {
    return this.currentHourFloat + 1e-9 >= this.evilHour;
  }

  isTimeUp(): boolean {
    return this.finished;
  }
}

export function createClock(options?: ClockOptions): GameClock {
  return new GameClock(options);
}
