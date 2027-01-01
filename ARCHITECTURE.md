# Architecture Overview

**The Cursed Park** is a browser-based first-person 3D horror escape game built with **TypeScript**, **Vite**, **Three.js**, **Rapier3D** (`@dimforge/rapier3d-compat`), and **Howler.js**. Modules communicate primarily through a lightweight typed event bus (`src/shared/events.ts`) and are orchestrated by `startGame()` in `src/core/game.ts`.

## High-Level System Architecture

```mermaid
flowchart TB
    Entry["index.html\nsrc/main.ts"] --> Loading["src/ui/loading.ts"]
    Loading --> Game["src/core/game.ts\nOrchestrator & Frame Loop"]

    subgraph Core["Core Services"]
        Input["core/input.ts"]
        Clock["core/clock.ts"]
        DaySys["core/daySystem.ts"]
        Save["core/save.ts"]
        Events["shared/events.ts\n(Typed Event Bus)"]
        Config["shared/config.ts"]
    end

    subgraph Gameplay["Gameplay Subsystems"]
        Player["player/controller.ts\n(Rapier KCC + Torch)"]
        Hiding["player/hiding.ts"]
        Inv["player/inventory.ts"]
        Enemy["enemy/\nbrain.ts · senses.ts · movement.ts"]
        Puzzles["puzzles/\ngardenShed · pumpHouse · controlRoom\nmirrorHouse · cctvRoom"]
    end

    subgraph WorldRender["World & Rendering"]
        Map["world/map.ts · path.ts\ninstancing.ts · textures.ts"]
        Rides["world/rides.ts · gates.ts\ntunnels.ts · bats.ts · sky.ts"]
        Lighting["world/lighting.ts"]
        Culler["render/culler.ts"]
        Grade["render/grade.ts\n(EffectComposer + GLSL)"]
    end

    subgraph Presentation["Audio, UI & Platform"]
        Audio["audio/sound.ts\naudio/footsteps.ts"]
        UI["ui/\nhome · hud · menu · diary\nparkMap · subtitles · jumpscare\ndayTransition · stats"]
        Platform["platform/\nandroid.ts · crazy.ts · poki.ts"]
    end

    Game --> Core
    Game --> Gameplay
    Game --> WorldRender
    Game --> Presentation

    Player --> Events
    Hiding --> Events
    Inv --> Events
    Clock --> Events
    Puzzles --> Events
    Rides --> Events
    Events --> Enemy
    Events --> DaySys
    Events --> Audio
    Events --> Grade
    Events --> UI
    Save --> Platform
```

## Architectural Principles

1. **Decoupled Event Bus**: Gameplay systems emit typed domain events (`playerNoise`, `playerStep`, `playerHidden`, `playerCaught`, `hourChanged`, `timeUp`, `puzzleSolved`, `itemUsed`, `waterSplash`, `clueFound`, `cctvRoomOpened`, `cctvAlert`, `powerBlackout`, `lightsRestored`) via `src/shared/events.ts`.
2. **Pure Logic Separation**: Core rules like `PumpValvePuzzle`, `ControlRoomPuzzle`, `MirrorHousePuzzle`, `RidesController`, `GameClock`, `createDaySystem`, `EnemySenses`, and headless `EnemyMovement` run without Three.js rendering, allowing fast unit tests under `tsx`.
3. **Fault-Isolated Frame Loop**: `src/core/game.ts` wraps every frame subsystem in `safe(name, task, fallback)`. If a subsystem throws at runtime, it is disabled and logged to the `F3` dev overlay instead of freezing the entire render loop.
4. **Minimal POV Rendering Budget**: Camera far plane is clamped at `58m`, `createDistanceCuller()` hides meshes/instances outside `CONFIG.renderDistance` (`40m`), shadow maps bake statically (`autoUpdate = false`), and `PointLight` count is capped at `6`.
5. **Lazy Dynamic Imports**: Heavy modules (`world/rides.ts`, `audio/sound.ts`, `enemy/brain.ts`, `enemy/testEnemy.ts`) load via `Promise.all([import(...)])` after initial scene render so startup feels responsive.

## Module Dependency Layers

```mermaid
flowchart BT
    L0["Layer 0: shared/\nconfig.ts · types.ts · events.ts"]
    L1["Layer 1: platform/ & core/save.ts\nandroid.ts · crazy.ts · poki.ts"]
    L2["Layer 2: World Primitives\ntextures.ts · models.ts · instancing.ts · path.ts"]
    L3["Layer 3: World, Physics & Audio\nmap.ts · gates.ts · lighting.ts · sky.ts · rides.ts\nsound.ts · footsteps.ts"]
    L4["Layer 4: Entities & Puzzles\nplayer/* · enemy/* · puzzles/*"]
    L5["Layer 5: Render & UI\nrender/* · ui/*"]
    L6["Layer 6: Orchestration\ncore/game.ts · main.ts"]

    L0 --> L1
    L0 --> L2
    L1 --> L3
    L2 --> L3
    L0 --> L4
    L3 --> L4
    L4 --> L5
    L3 --> L5
    L5 --> L6
    L4 --> L6
```

## Runtime Directory Layout

| Directory | Responsibility | Key Files |
| --------- | -------------- | --------- |
| `src/core/` | Lifecycle, loop, clock, lives, input, saves | `game.ts`, `clock.ts`, `daySystem.ts`, `input.ts`, `save.ts` |
| `src/player/` | First-person physics, hiding, inventory | `controller.ts`, `hiding.ts`, `inventory.ts` |
| `src/enemy/` | AI brain, senses, A* navgrid + Rapier slide | `brain.ts`, `senses.ts`, `movement.ts`, `testEnemy.ts` |
| `src/puzzles/` | Five interconnected park puzzles | `gardenShed.ts`, `pumpHouse.ts`, `controlRoom.ts`, `mirrorHouse.ts`, `cctvRoom.ts` |
| `src/world/` | Geometry, rides, lighting, sky, PBR textures | `map.ts`, `rides.ts`, `gates.ts`, `tunnels.ts`, `lighting.ts`, `sky.ts`, `bats.ts`, `models.ts`, `textures.ts`, `instancing.ts`, `path.ts`, `footpathDetails.ts` |
| `src/render/` | Post-processing & visibility culling | `grade.ts`, `culler.ts` |
| `src/audio/` | Music layers, SFX, procedural DSP footsteps | `sound.ts`, `footsteps.ts` |
| `src/ui/` | DOM overlays, HUD, diary, minimap, scares | `home.ts`, `loading.ts`, `hud.ts`, `menu.ts`, `diary.ts`, `parkMap.ts`, `dayTransition.ts`, `subtitles.ts`, `jumpscare.ts`, `stats.ts` |
| `src/platform/` | Web portal & mobile storage shims | `android.ts`, `crazy.ts`, `poki.ts` |
| `src/shared/` | Constants, event bus, TypeScript types | `config.ts`, `events.ts`, `types.ts` |

## Physics Collision Groups (Rapier3D)

| Group Mask | Entity / Geometry | Purpose |
| ---------- | ----------------- | ------- |
| `0x0001` | Default static world props (trees, poles, ground) | Blocks both player & enemy |
| `0x0002` | Hinged house doors | Blocks movement while closed; swings open for player/enemy |
| `0x0004` | House walls & solid enclosures | Line-of-sight and navigation blockers |
| `0x0008` | Enemy kinematic capsule (`ENEMY_CAPSULE_RADIUS = 0.32`) | Collides with `0xFFFF` while remaining separable from static queries |

## Further Reading

- [Game Loop & Orchestration](./docs/GAME_LOOP.md)
- [Event Bus Reference](./docs/EVENT_BUS.md)
- [Master State Machines](./docs/STATE_MACHINES.md)
- [Enemy AI Architecture](./docs/ENEMY_AI.md)
- [Puzzle Progression Flowchart](./docs/PUZZLE_FLOWCHART.md)
- [Rendering Pipeline](./docs/RENDERING_PIPELINE.md)
- [Audio System](./docs/AUDIO_SYSTEM.md)
