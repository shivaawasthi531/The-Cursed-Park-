# Changelog

All notable changes to **The Cursed Park** are documented in this file. This project follows a Conventional Commits-based history while in pre-1.0 development (`v0.1.0`).

## Development Timeline

```mermaid
flowchart LR
    P1["Phase 1\nCore Setup, Map\n& First-Person Player"] --> P2["Phase 2\nNight Clock, Enemy AI\n& 5-Puzzle Chain"]
    P2 --> P3["Phase 3\nDetailing, PBR Textures\n& Models"]
    P3 --> P4["Phase 4\nAudio, Park Map\n& Day/Lives System"]
    P4 --> P5["PR #8\nHollow Wardrobes, Cutscenes\n& POV Distance Culler"]
```

## [Unreleased] — `main` (Post-PR #8)

### Added
- Full project documentation suite (community standards, architecture, flowcharts, and subsystem guides).

## [PR #8] — `feat/wardrobe-audio-cutscenes-opt` (`f8e4afe`)

### Added
- **Hollow Enterable Wardrobes** (`src/world/map.ts`, `src/player/hiding.ts`, `src/player/controller.ts`, `src/shared/types.ts`):
  - Extended `HideSpot` with `insideX`, `insideZ`, `facingYaw`, and `setDoorOpen`.
  - Rebuilt wardrobes as hollow enclosures with hinged doors and automatic door close timers (`380ms` on enter, `650ms` on exit).
  - Added outward slat-peek view (`enterWardrobe` / `exitWardrobe`) and door creak audio callback.
- **Fullscreen Video Cutscenes** (`src/core/game.ts`):
  - Intro sequence cutscene video.
  - `Hidden.mp4` (all 4 diary pages collected secret ending).
  - `Success.mp4` (standard escape ending).
  - `Failed.mp4` (caught past 4 a.m. or out of lives game-over ending).
- **POV Distance Culler** (`src/render/culler.ts`, `src/shared/config.ts`):
  - Added lightweight distance-based culling (`CONFIG.renderDistance = 40`).
  - Tightened camera far plane to `58m` while preserving sky moon/stars at `50m`.
- **Day & Lives System Tests** (`tests/daySystem.test.mts`) and **Enemy Navigation Tests** (`tests/enemyNav.test.mts`).

### Changed
- **Audio** (`src/audio/sound.ts`): Replaced breathing loops with per-step procedural gravel/dirt footsteps.
- **Enemy AI & Navigation** (`src/enemy/brain.ts`, `src/enemy/movement.ts`):
  - Added `setYaw()` helper for indoor left/right head sweeping when checking rooms and noise sources.
  - Routed cleanly through house doorway centers with stuck recovery back toward room centers.
  - Widened doorway proximity check and door wait timer (`1.6s`).
- **World Doors** (`src/world/map.ts`): Widened enemy door-open trigger radius and motor stiffness.
- **Core Integration** (`src/core/game.ts`): Wired distance culler, CCTV gate check (`map.isCctvUnlocked()`), wardrobe hiding callbacks, and intro/ending videos.

## [Day System & UI Simplification]

### Added
- **Multi-Day / Lives Loop** (`src/core/daySystem.ts`, `src/ui/dayTransition.ts`):
  - 3 days (3 lives) per run with temporary `sessionStorage` progress (`cursedPark.tempProgress.v1`).
  - Caught between 12:00 a.m. and 4:00 a.m. advances Day 1 → Day 2 → Day 3.
  - Caught at or after 4:00 a.m. ends the run immediately with no remaining days.
- Minimal Day & Lives HUD indicator (`src/ui/hud.ts`).

### Changed
- Simplified pause and ending screens (`src/ui/menu.ts`).
- Wired home screen, day transitions, lives, entity audio, and door checks into `src/core/game.ts`.

## [Phase 4 — Audio & Park Map]

### Added
- Howler.js layered music & proximity audio (`src/audio/sound.ts`) using `backgroundmusic.mp3`, `intense.mp3`, `payal.mp3`, and `jumpscare.mp3`.
- Procedural Web Audio footstep synthesizer (`src/audio/footsteps.ts`) for grass, stone, and wood surfaces.
- Interactive in-game park map (`src/ui/parkMap.ts`).

## [Phase 1–3 — Core Engine, AI, Puzzles & Detailing]

### Added
- First-person Rapier3D KinematicCharacterController player with stamina, crouching, flashlight flicker/blackout, and inventory.
- Night Clock (`src/core/clock.ts`) running 12:00 a.m. → 4:00 a.m. (10 real minutes total: 120s/hr before evil hour, 240s for 3→4 a.m.).
- Enemy AI (`brain.ts`, `senses.ts`, `movement.ts`) with patrol, investigate, search, and chase states plus evil-hour tunnel shortcuts.
- 5 interconnected puzzles: Garden Shed, Pump House, Control Room, Mirror House, and CCTV Room.
- Interactive rides (`src/world/rides.ts`), destructible gate boards & hinged gates (`src/world/gates.ts`), bats (`src/world/bats.ts`), sky dome (`src/world/sky.ts`), and flickering lamps (`src/world/lighting.ts`).
- Post-processing GLSL color grade shader (`src/render/grade.ts`) with danger vignette, chromatic aberration, grain, and sickly evil-hour tint.
- Procedural PBR texture generator (`src/world/textures.ts`) and spatial cell instancing (`src/world/instancing.ts`).
- Persistent save layer (`src/core/save.ts`) with Capacitor Android Preferences support (`src/platform/android.ts`) and CrazyGames SDK wrapper (`src/platform/crazy.ts`).
