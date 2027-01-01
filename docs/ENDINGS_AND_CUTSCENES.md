# Endings & Cutscenes

**The Cursed Park** uses four fullscreen MP4 video cutscenes wired into `src/core/game.ts` via `playFullscreenVideo(src, onDone, muteGameAudio)`.

## Ending Decision Flowchart

```mermaid
flowchart TD
    Play["Home Screen: Click Play"] --> Intro["Intro Cutscene\nWhatsApp Video 2027-01-01 at 1.44.28 PM.mp4"]
    Intro --> Day1["Day 1 Start Transition\n(12:00 a.m., 3 Lives)"]
    Day1 --> Run["Active Gameplay"]

    Run -- "Gate opened\n(planks broken + unlocked)" --> Secret{"data.pages.length == 4?"}
    Secret -- "Yes" --> HardMode["Set data.hardMode = true\nsave()"]
    HardMode --> Hidden["Play Hidden.mp4\n(Audio muted during video)"]
    Hidden --> HiddenText["Menu: 'The curse is broken'"]

    Secret -- "No" --> Success["Play Success.mp4\n(Audio muted during video)"]
    Success --> SuccessText["Menu: 'You escaped… but someone is crying'"]

    Run -- "timeUp (4:00 a.m.)" --> FailedTime["Play Failed.mp4"]
    FailedTime --> TimeText["Menu: 'The Gates Have Vanished'"]

    Run -- "playerCaught & >= 4:00 a.m." --> Failed4["Play Failed.mp4"]
    Failed4 --> Caught4Text["Menu: 'Caught Past 4 A.M.'"]

    Run -- "playerCaught on Day 3" --> FailedLives["Play Failed.mp4"]
    FailedLives --> LivesText["Menu: 'No Lives Left'"]
```

## Cutscene Inventory

| Cutscene | Repository File | Trigger | Game Audio Muted | Post-Video Action |
| -------- | --------------- | ------- | ---------------- | ----------------- |
| Intro | `WhatsApp Video 2027-01-01 at 1.44.28 PM.mp4` | Clicking Play on Home Screen | `false` | `crazy.start()`, `daySystem.startFreshRun()`, `showStartSequence()` |
| Standard Escape | `Success.mp4` | Exiting gate with `< 4` diary pages | `true` | `daySystem.endRun()`, ending menu |
| Secret Escape | `Hidden.mp4` | Exiting gate with all `4` diary pages | `true` | `data.hardMode = true`, `save()`, `daySystem.endRun()`, ending menu |
| Game Over | `Failed.mp4` | Caught past 4 a.m., Day 3 caught, or `timeUp` | `true` | `daySystem.endRun()`, ending menu |

## Gate Escape Mechanics (`src/world/gates.ts`)

Both the North Gate (`z = -70`) and South Gate (`z = +70`) use physical hinged Rapier rigid bodies and 3 wooden boards fastened with `ImpulseJoint` fixed joints:
1. **Break Boards**: Using `hammer` on `gatePlanks` removes the fixed joints, fires plank impulses, spawns 24 dust particles, plays `playWoodCrack()`, and emits `playerNoise(1.35)`.
2. **Unlock Rusty Lock**: Using `masterKey` consumes the key and unlocks the gate.
3. **Push Open & Escape**: Walking through the opened gate triggers the `escaped()` callback (guarded by `endingPlaying || menu.state.over`).

## Playback Safety

`playFullscreenVideo()` guarantees clean termination on `ended`, `error`, or rejected `video.play()` promise (e.g., autoplay restrictions or missing codecs), removing the overlay (`z-index: 30000`), restoring audio mute state, and advancing to the next state.

## Secret Ending Diary Pages (`src/ui/diary.ts`)

Four lore pages are randomly placed among 6 candidate spots (`[-34.3,-27.5]`, `[32,-35]`, `[34,29]`, `[-36,30]`, `[10,2.4]`, `[-42,-4]`) and saved persistently to `data.pages` via `save()`. Collecting all 4 unlocks `Hidden.mp4` and sets `data.hardMode = true`.
