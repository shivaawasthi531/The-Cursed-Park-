# Night Clock & Day System

**The Cursed Park** runs on a two-layer survival time structure:
1. **`GameClock` (`src/core/clock.ts`)** — Tracks a single night from `12:00 a.m.` to `4:00 a.m.` across **10 real minutes** (`600s`).
2. **`createDaySystem` (`src/core/daySystem.ts`)** — Gives the player **3 days (3 lives)** per run to escape before `4:00 a.m.`, preserving temporary run progress across Day 1 → Day 2 → Day 3.

## Night Clock Timeline

```mermaid
flowchart LR
    T0["12:00 a.m.\n(0:00 real)\nNormal Hour"] -->|"120s"| T1["1:00 a.m.\n(2:00 real)\nNormal Hour"]
    T1 -->|"120s"| T2["2:00 a.m.\n(4:00 real)\nNormal Hour"]
    T2 -->|"120s"| T3["3:00 a.m.\n(6:00 real)\nEVIL HOUR"]
    T3 -->|"240s (2x longer!)"| T4["4:00 a.m.\n(10:00 real)\nTIME UP"]
```

| Game Hour | Real Duration | Cumulative Time | Key Changes |
| --------- | ------------- | --------------- | ----------- |
| `12:00 → 1:00 a.m.` | `120s` (2 min) | `2:00` | Standard patrol, base senses |
| `1:00 → 2:00 a.m.` | `120s` (2 min) | `4:00` | Standard patrol |
| `2:00 → 3:00 a.m.` | `120s` (2 min) | `6:00` | Final calm hour |
| `3:00 → 4:00 a.m.` (**Evil Hour**) | `240s` (4 min) | `10:00` | Enemy `1.35×` speed, sharper hearing/sight, tunnels open, Ferris wheel spins, sickly color grade, danger pulse |
| `4:00 a.m.` | — | `10:00` | `timeUp` emitted — run ends immediately |

> **Note:** `formatHour()` displays time in 10-minute increments (`12:00 a.m.`, `12:10 a.m.`, ..., `4:00 a.m.`). `CONFIG.hourSeconds` is defined as `180`, while `GameClock` defaults to `hourSeconds = 120` and `evilHourSeconds = 240` for the 6+4 = 10-minute pacing.

## Caught Outcome Flowchart (`resolveCaughtOutcome`)

```mermaid
flowchart TD
    Caught["playerCaught Event"] --> Cutoff{"isTimeUp OR\nhourFloat >= 4.0?"}
    Cutoff -- "Yes" --> GO4["gameOver (reason: 'after4am')\nPlay Failed.mp4\nClear sessionStorage"]
    Cutoff -- "No" --> DayCheck{"currentDay < 3?"}
    DayCheck -- "Yes" --> NextDay["nextDay = currentDay + 1\nlivesRemaining = 3 - nextDay + 1\nPersist tempProgress\nPlay dayTransition\nReset player & clock to 12:00 a.m."]
    DayCheck -- "No (Day 3)" --> GONoLives["gameOver (reason: 'noLives')\nPlay Failed.mp4\nClear sessionStorage"]
```

## Lives Mapping (`livesForDay`)

| Current Day | Lives Remaining | Next Caught Outcome (Before 4 a.m.) |
| ----------- | --------------- | ----------------------------------- |
| Day 1 | `3` | Advance to Day 2 (`2` lives) |
| Day 2 | `2` | Advance to Day 3 (`1` life) |
| Day 3 | `1` | Game Over (`noLives`) |

## What Persists Between Days (Temporary Run Storage)

Stored in `sessionStorage` under key `cursedPark.tempProgress.v1`:

```ts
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
```

When the run ends via **Escape**, **4:00 a.m. Time Up**, or **Game Over**, `daySystem.endRun()` removes `cursedPark.tempProgress.v1`.

## GameClock Public API

- `update(realDeltaSeconds)` — Advances clock when unpaused and unfinished; emits `hourChanged` on integer boundaries and `timeUp` at `endHour`.
- `reset()` — Resets elapsed time and emitted hour back to `0`.
- `jumpToHour(targetHour)` — Testing helper to skip forward (or reset and jump).
- `setTimeScale(scale)` / `setPaused(paused)` — Speed and pause controls.
- `getHour()`, `getHourFloat()`, `getFormattedTime()`, `getProgress()`, `isEvilHour()`, `isTimeUp()`.
