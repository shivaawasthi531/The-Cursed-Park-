# Game Loop & Orchestration

`src/main.ts` and `src/core/game.ts` bootstrap every subsystem, wire cross-module event handlers, manage fullscreen video cutscenes, and run the fault-isolated `renderer.setAnimationLoop()` tick.

## Startup Sequence Diagram

```mermaid
sequenceDiagram
    participant Main as src/main.ts
    participant Load as ui/loading.ts
    participant Game as core/game.ts
    participant Rapier as Rapier3D WASM
    participant CG as platform/crazy.ts
    participant World as world/map.ts
    participant Lazy as Lazy Imports

    Main->>Load: createLoading()
    Load-->>Main: intro promise resolves
    Main->>Game: startGame()
    Game->>Rapier: await RAPIER.init()
    Game->>CG: Promise.race([crazy.init(), 2000ms timeout])
    Game->>Game: await load() saved diary/clues
    Game->>World: createMap(scene, physics) + physics.step()
    Game->>Game: Spawn clearance check (Capsule + Cuboid)
    Game->>Game: createLighting(), createSky(), createDistanceCuller()
    Game->>Game: Initial renderer.render() + rAF
    Game->>Lazy: Promise.all([rides, audio, brain, testEnemy])
    Game->>Game: Create Player, Inventory, Hiding, Puzzles, Gates, Enemy, UI
    Game->>Game: Start renderer.setAnimationLoop(...)
```

## Per-Frame Animation Loop Flowchart

```mermaid
flowchart TD
    Start["Frame Start\nrenderer.info.reset()\nstats.begin()"] --> Delta["dt = min(clock.getDelta(), 0.05)"]
    Delta --> TakeInput["Take edge inputs:\nuse = takeUse()\ndrop = takeDrop()"]
    TakeInput --> Active{"gameStarted &&\n!dayTransition.isBlocking() &&\n!handlingCaught &&\nstart hidden &&\n!paused && !over && !diary.open?"}

    Active -- "No" --> IdleAudio["Set audio idle\n& enemy audio Infinity"]
    Active -- "Yes" --> Clock["Update nightClock\n& HUD clock / stamina"]
    Clock --> EvilPulse{"isEvilHour &&\n!enemiesDisabled?"}
    EvilPulse -- "Yes" --> GradePulse["Pulse grade danger >= 0.28..0.44"]
    EvilPulse -- "No" --> Scare
    GradePulse --> Scare["scare(dt, player.hidden) -> stuck"]

    Scare --> StuckCheck{"stuck?"}
    StuckCheck -- "Yes" --> ZeroLook["Zero lookX/lookY\nSkip player & interact"]
    StuckCheck -- "No" --> UpdatePlayer["player.update(dt)\n& evaluate interaction prompts"]

    ZeroLook --> Visuals
    UpdatePlayer --> Visuals["Update pump, control, mirror visuals"]
    Visuals --> EnemyTick{"!stuck && !enemiesDisabled?"}
    EnemyTick -- "Yes" --> RunEnemy["enemy(dt, player.state)"]
    EnemyTick -- "No" --> RidesTick
    RunEnemy --> RidesTick["rides.update() · audio.update()\naudio.setMovement() · audio.setEntityAudio()"]
    RidesTick --> MapTick["parkMap.update()"]
    MapTick --> CctvCheck{"Distance to CCTV room < 16m?"}
    CctvCheck -- "Yes" --> CctvRender["cctv.update(dt, p)"]
    CctvCheck -- "No" --> GateTick
    CctvRender --> GateTick["gates.update(dt)"]

    IdleAudio --> Shared
    GateTick --> Shared["Sync dropped item rigid bodies"]
    Shared --> Env["lighting.update() · subtitles.update()\nsky(dt, camPos) · culler.update(camPos)"]
    Env --> Render["grade.render(dt)\nstats.end()"]
    Render --> Debug{"DEV && !debug.hidden?"}
    Debug -- "Yes" --> WriteDebug["Update F3 debug pre overlay"]
    Debug -- "No" --> End["Frame End"]
    WriteDebug --> End
```

## Fault Isolation (`safe` Wrapper)

Every major per-frame subsystem executes inside:

```ts
const safe = <T>(name: string, task: () => T, fallback: T): T => {
  if (disabledSubsystems.has(name)) return fallback;
  try { return task(); }
  catch (error) {
    disabledSubsystems.add(name);
    lastException = `${name}: ...`;
    console.error(`[game] Disabled failing subsystem: ${name}`, error);
    return fallback;
  }
};
```

If a non-critical subsystem (e.g., `rides update` or `park map`) throws an unexpected exception, it is cleanly disabled for the remainder of the session while rendering and player controls keep running.

## First-Frame Spawn Clearance Guard

Right after `createMap(scene, physics)` and `physics.step()`, `game.ts` runs:
1. `physics.intersectionWithShape` with a `Capsule(0.5, 0.35)` at `{ x: CONFIG.spawn.x, y: 0.87, z: CONFIG.spawn.z }`.
2. `physics.intersectionsWithShape` with a `Cuboid(1.35, 0.8, 1.35)` around spawn.
3. Logs `[player] Spawn clearance warning:` if any fixed collider overlaps spawn.

## Fullscreen Video Cutscenes

`playFullscreenVideo(src, onDone, muteGameAudio)` exits pointer lock, optionally mutes game audio, mounts a full-viewport `<video>` overlay at `z-index: 30000`, and invokes `onDone()` on `ended`, `error`, or rejected `.play()` promise so gameplay is never permanently blocked if a browser blocks playback.

## Dev-Only Controls (`import.meta.env.DEV`)

| Key | Action |
| --- | ------ |
| `F1` | Teleport near spawn bench note `(3, 10)` |
| `F2` | Teleport to Pump House `(34, -30)` |
| `F3` | Toggle debug HUD overlay |
| `F4` | Teleport to Control Room `(32, 26)` |
| `F5` | Teleport to Mirror House `(-36, 27)` |
| `F6` | Teleport to CCTV Room `(-14, -43)` |
| `F7` | Teleport to South Exit Gate `(0, 67)` |
| `F9` | Toggle enemy AI & visibility (`enemiesDisabled`) |
| `K` | Emit all 5 `puzzleSolved` rewards |
| `T` | Emit `timeUp` |
| `U` | Advance `nightClock` by +1 hour |
