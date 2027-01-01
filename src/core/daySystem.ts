export const MAX_DAYS = 3;
export const CAUGHT_CUTOFF_HOUR = 4; // 4:00 a.m. — at or after this hour, all ends (no further day)
export const TEMP_PROGRESS_KEY = 'cursedPark.tempProgress.v1';

export interface TempRunProgress {
  day: number;
  lives: number;
  solvedRewards: string[];
  inventoryItems: string[];
  selectedItem: string;
  clues: Record<string, string>;
  pages: number[];
  updatedAt: number;
}

export type CaughtOutcome =
  | { action: 'nextDay'; nextDay: number; livesRemaining: number }
  | { action: 'gameOver'; reason: 'after4am' | 'noLives' };

export function livesForDay(day: number, maxDays = MAX_DAYS): number {
  return Math.max(0, Math.min(maxDays, maxDays - day + 1));
}

/**
 * Resolves what happens when the player is caught:
 * - At or after 4:00 a.m. (or when time is up): game ends immediately — no Day 2 / Day 3.
 * - Between 12:00 a.m. and 4:00 a.m.:
 *   - Day 1 -> Day 2 (2 lives remaining)
 *   - Day 2 -> Day 3 (1 life remaining)
 *   - Day 3 -> Game Over (0 lives remaining)
 */
export function resolveCaughtOutcome(
  currentDay: number,
  hourFloat: number,
  isTimeUp = false,
  maxDays = MAX_DAYS,
  cutoffHour = CAUGHT_CUTOFF_HOUR,
): CaughtOutcome {
  if (isTimeUp || hourFloat + 1e-6 >= cutoffHour) {
    return { action: 'gameOver', reason: 'after4am' };
  }
  if (currentDay < maxDays) {
    const nextDay = currentDay + 1;
    return {
      action: 'nextDay',
      nextDay,
      livesRemaining: livesForDay(nextDay, maxDays),
    };
  }
  return { action: 'gameOver', reason: 'noLives' };
}

export interface TempStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): TempStorageLike | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export function createDaySystem(store: TempStorageLike | null = getDefaultStorage()) {
  let day = 1;
  const solvedRewards = new Set<string>();
  let inventoryItems: string[] = ['torch'];
  let selectedItem = 'torch';
  let clues: Record<string, string> = {};
  let pages: number[] = [];

  const snapshot = (): TempRunProgress => ({
    day,
    lives: livesForDay(day),
    solvedRewards: [...solvedRewards],
    inventoryItems: [...inventoryItems],
    selectedItem,
    clues: { ...clues },
    pages: [...pages],
    updatedAt: Date.now(),
  });

  const persist = (): void => {
    if (!store) return;
    try {
      store.setItem(TEMP_PROGRESS_KEY, JSON.stringify(snapshot()));
    } catch {
      // Ignore storage quota / privacy mode errors; in-memory state still works.
    }
  };

  const clearStorage = (): void => {
    if (!store) return;
    try {
      store.removeItem(TEMP_PROGRESS_KEY);
    } catch {
      // Ignore storage errors.
    }
  };

  return {
    getDay: () => day,
    getLives: () => livesForDay(day),
    getMaxDays: () => MAX_DAYS,
    getSnapshot: snapshot,

    startFreshRun(): TempRunProgress {
      day = 1;
      solvedRewards.clear();
      inventoryItems = ['torch'];
      selectedItem = 'torch';
      clues = {};
      pages = [];
      clearStorage();
      persist();
      return snapshot();
    },

    recordReward(reward: string): void {
      if (!reward) return;
      solvedRewards.add(reward);
      persist();
    },

    recordInventory(items: string[], selected: string): void {
      inventoryItems = [...items];
      selectedItem = selected;
      persist();
    },

    recordClue(id: string, text: string): void {
      clues[id] = text;
      persist();
    },

    recordPages(pageList: number[]): void {
      pages = [...pageList];
      persist();
    },

    handleCaught(hourFloat: number, isTimeUp = false): CaughtOutcome {
      const outcome = resolveCaughtOutcome(day, hourFloat, isTimeUp, MAX_DAYS, CAUGHT_CUTOFF_HOUR);
      if (outcome.action === 'nextDay') {
        day = outcome.nextDay;
        persist();
      } else {
        clearStorage();
      }
      return outcome;
    },

    endRun(): void {
      clearStorage();
    },

    loadTemp(): TempRunProgress | null {
      if (!store) return null;
      try {
        const raw = store.getItem(TEMP_PROGRESS_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as TempRunProgress;
      } catch {
        return null;
      }
    },
  };
}
