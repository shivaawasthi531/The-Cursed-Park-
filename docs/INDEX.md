# Documentation Index

Welcome to the documentation hub for **The Cursed Park** — a first-person 3D horror escape game built with Three.js, TypeScript, Vite, Rapier3D, and Howler.js.

## Documentation Map

```mermaid
flowchart TB
    Root["The Cursed Park Docs (40 files)"]

    Root --> Community["Community & Repo (10)"]
    Community --> C1["CODE_OF_CONDUCT.md"]
    Community --> C2["SECURITY.md · PRIVACY.md"]
    Community --> C3["CONTRIBUTING.md · GOVERNANCE.md"]
    Community --> C4["ARCHITECTURE.md · ROADMAP.md"]
    Community --> C5["CHANGELOG.md · SUPPORT.md · MAINTAINERS.md"]

    Root --> Core["Core & Player Systems (9)"]
    Core --> S1["GAME_LOOP · EVENT_BUS · STATE_MACHINES"]
    Core --> S2["NIGHT_CLOCK_AND_DAY_SYSTEM"]
    Core --> S3["PLAYER_CONTROLLER · INPUT_SYSTEM"]
    Core --> S4["HIDING_AND_WARDROBES · INVENTORY_AND_ITEMS"]

    Root --> AI["Enemy AI & Puzzles (6)"]
    AI --> A1["ENEMY_AI · ENEMY_SENSES · ENEMY_NAVIGATION"]
    AI --> A2["PUZZLE_FLOWCHART · PUZZLE_DETAILS"]
    AI --> A3["ENDINGS_AND_CUTSCENES"]

    Root --> World["World, Render, Audio & UI (7)"]
    World --> W1["WORLD_AND_MAP · RIDES_AND_LANDMARKS"]
    World --> W2["RENDERING_PIPELINE · AUDIO_SYSTEM"]
    World --> W3["UI_AND_HUD · SAVE_AND_PERSISTENCE · PLATFORM_ADAPTERS"]

    Root --> Ops["Assets, Testing & Ops (8)"]
    Ops --> O1["ASSETS_AND_MODELS · CONFIGURATION"]
    Ops --> O2["TESTING · DEPLOYMENT · PERFORMANCE"]
    Ops --> O3["CODE_STYLE · TROUBLESHOOTING · GLOSSARY"]
```

## Root Repository Documents

- [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) — Community standards and enforcement flowchart
- [SECURITY.md](../SECURITY.md) — Threat model, disclosure workflow, and best practices
- [CONTRIBUTING.md](../CONTRIBUTING.md) — Local setup, conventions, and PR workflow
- [ARCHITECTURE.md](../ARCHITECTURE.md) — Layered system architecture and physics groups
- [CHANGELOG.md](../CHANGELOG.md) — Release and commit milestone history
- [ROADMAP.md](../ROADMAP.md) — Completed phases and planned features
- [GOVERNANCE.md](../GOVERNANCE.md) — Maintainer decision-making model
- [SUPPORT.md](../SUPPORT.md) — Help routing and bug report checklist
- [MAINTAINERS.md](../MAINTAINERS.md) — Subsystem ownership table
- [PRIVACY.md](../PRIVACY.md) — Local storage keys and SDK privacy posture

## Core Systems & Player

- [GAME_LOOP.md](./GAME_LOOP.md) — Startup sequence, animation loop, and fault isolation
- [EVENT_BUS.md](./EVENT_BUS.md) — Complete typed event catalog and producer/consumer map
- [STATE_MACHINES.md](./STATE_MACHINES.md) — Unified state diagrams across subsystems
- [NIGHT_CLOCK_AND_DAY_SYSTEM.md](./NIGHT_CLOCK_AND_DAY_SYSTEM.md) — 12 a.m.–4 a.m. clock and 3-day survival loop
- [PLAYER_CONTROLLER.md](./PLAYER_CONTROLLER.md) — Rapier KCC, stamina, crouch, and flashlight
- [INPUT_SYSTEM.md](./INPUT_SYSTEM.md) — Keyboard/mouse pointer lock and mobile dual-joystick UI
- [HIDING_AND_WARDROBES.md](./HIDING_AND_WARDROBES.md) — Hollow wardrobes and outward slat-peek view
- [INVENTORY_AND_ITEMS.md](./INVENTORY_AND_ITEMS.md) — Item slots, equip, cycle, drop, and pickup physics

## Enemy AI, Puzzles & Endings

- [ENEMY_AI.md](./ENEMY_AI.md) — State machine, mood/tension surges, and animation rig
- [ENEMY_SENSES.md](./ENEMY_SENSES.md) — Sight cone, Rapier LOS raycasts, and hearing falloff
- [ENEMY_NAVIGATION.md](./ENEMY_NAVIGATION.md) — Navgrid A*, capsule sliding, doorways, and tunnels
- [PUZZLE_FLOWCHART.md](./PUZZLE_FLOWCHART.md) — Master dependency graph from spawn to escape
- [PUZZLE_DETAILS.md](./PUZZLE_DETAILS.md) — Deep specs for all 5 puzzles
- [ENDINGS_AND_CUTSCENES.md](./ENDINGS_AND_CUTSCENES.md) — Intro, `Hidden`, `Success`, and `Failed` cutscenes

## World, Rendering, Audio, UI & Platform

- [WORLD_AND_MAP.md](./WORLD_AND_MAP.md) — Park layout, coordinates, houses, and paths
- [RIDES_AND_LANDMARKS.md](./RIDES_AND_LANDMARKS.md) — Carousel, Ferris wheel, train, swings, tunnels, bats, gates
- [RENDERING_PIPELINE.md](./RENDERING_PIPELINE.md) — Color grade shader, distance culler, lighting, sky
- [AUDIO_SYSTEM.md](./AUDIO_SYSTEM.md) — Howler.js music layers and procedural DSP footsteps
- [UI_AND_HUD.md](./UI_AND_HUD.md) — Menus, HUD, diary, minimap, jumpscare, transitions
- [SAVE_AND_PERSISTENCE.md](./SAVE_AND_PERSISTENCE.md) — Storage backends and data schemas
- [PLATFORM_ADAPTERS.md](./PLATFORM_ADAPTERS.md) — Capacitor Android, CrazyGames SDK, Poki stub

## Assets, Configuration, Testing & Operations

- [ASSETS_AND_MODELS.md](./ASSETS_AND_MODELS.md) — GLB models, MP3s, MP4s, PBR textures, instancing
- [CONFIGURATION.md](./CONFIGURATION.md) — Tuning constants and build config reference
- [TESTING.md](./TESTING.md) — Test suite, `tsx`, and `happy-dom` setup
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Vite build, Cloudflare Wrangler, Android, CrazyGames
- [PERFORMANCE.md](./PERFORMANCE.md) — Culling, shadows, instancing, and CCTV throttling
- [CODE_STYLE.md](./CODE_STYLE.md) — TypeScript, naming, and commit standards
- [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) — Common errors, debug keys, and fixes
- [GLOSSARY.md](./GLOSSARY.md) — Key terms, symbols, and coordinate conventions
