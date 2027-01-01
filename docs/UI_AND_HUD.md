# UI & HUD System

All user interface overlays live under `src/ui/` as lightweight vanilla DOM elements layered over the WebGL canvas with explicit `z-index` stacking and clean pause/modal guards.

## UI Layer Stack & Transition Flowchart

```mermaid
flowchart TB
    Canvas["WebGL Canvas (Base)"]
    Hud["ui/hud.ts\nClock · Day/Lives · Stamina · Hotbar · Prompts"]
    Sub["ui/subtitles.ts\nIntro & Story Captions"]
    Map["ui/parkMap.ts\nToggleable Map [KeyM] + Tree/Enemy Dots"]
    Banner["CCTV Alert Banner (z: 20)\n'She is coming to check — Hide!!'"]
    Diary["ui/diary.ts (z: 100)\n4 Lore Pages & Clues [KeyJ]"]
    Menu["ui/menu.ts\nPause [P / Esc] & Ending Overlay"]
    Home["ui/home.ts\nTitle & Play Button"]
    DayTrans["ui/dayTransition.ts\nBlackout Day 1/2/3 Card"]
    Video["Fullscreen Video Cutscene (z: 30000)"]
    Debug["F3 Debug Pre (z: 20000, DEV only)"]

    Canvas --> Hud --> Sub --> Map --> Banner --> Diary --> Menu --> Home --> DayTrans --> Debug --> Video
```

## Module Summary

| Module | File | Primary Responsibility |
| ------ | ---- | ---------------------- |
| Loading Screen | `src/ui/loading.ts` | Boot splash & intro promise gating `startGame()` |
| Home Screen | `src/ui/home.ts` | Title screen and `playButton` triggering intro video |
| HUD | `src/ui/hud.ts` | Formatted clock (turns urgent at evil hour), day/lives indicator, stamina bar (with exhaustion state), item hotbar, center interaction prompt |
| Park Map | `src/ui/parkMap.ts` | In-game top-down map (`KeyM`) showing player facing, trees (`setTrees`), and Ferris wheel enemy reveal |
| Diary | `src/ui/diary.ts` | Modal (`KeyJ` / `Esc`) displaying collected story pages (`0/4`–`4/4`) and `clueFound` notes |
| Subtitles | `src/ui/subtitles.ts` | Timed colored caption lines (`playIntro()`, `say(text, duration, color)`) |
| Day Transition | `src/ui/dayTransition.ts` | Full-black sequence overlays for Day 1 start (`showStartSequence`) and caught retries (`showDay`) |
| Menu | `src/ui/menu.ts` | Pause menu (`Resume` / settings) and end screen (`title`, `subtitle`, restart callback) |
| Jumpscare | `src/ui/jumpscare.ts` | Bench sitter (`jumpscare_entity.glb`) & caught lunge (`entity.glb`), locks look for `1.5s` (`STUCK_TIME`) |
| Performance Stats | `src/ui/stats.ts` | Wraps frame timing & renderer telemetry (`begin()` / `end()`) |

## Jumpscare Bench Sitter (`src/ui/jumpscare.ts`)

- Randomly selects among the 4 park bench coordinates: `[3, 10.2]`, `[-3, -20]`, `[30, 3]`, `[-42, -3]`.
- Vanishes when player approaches within `4.5m` (`VANISH_AT`), lunges in `0.28s` (`LUNGE_TIME`), freezes player look for `1.5s` (`STUCK_TIME`), and returns after `30s` (`RETURN_AFTER`).
- Triggering the caught scare swaps visibility from `sitterRig` (`jumpscare_entity.glb`) to `caughtRig` (`entity.glb`) with a cold blue point light (`0xdceaff`).

## Modal Input Guards

Inside `src/core/game.ts`, gameplay updates pause automatically whenever any of these are true:
- `!gameStarted`
- `dayTransition.isBlocking()`
- `handlingCaught`
- `start.style.display !== 'none'`
- `menu.state.paused` or `menu.state.over`
- `diary.open`
