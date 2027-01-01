# Roadmap

This document tracks the completed milestones, active work, and future goals for **The Cursed Park**.

## Milestone Flow

```mermaid
flowchart LR
    M1["M1: Foundation\n(Completed)"] --> M2["M2: AI & Puzzles\n(Completed)"]
    M2 --> M3["M3: World & Visuals\n(Completed)"]
    M3 --> M4["M4: Audio, Map & Days\n(Completed)"]
    M4 --> M5["M5: Polish & Cutscenes\n(Completed)"]
    M5 --> M6["M6: Mobile & Release\n(Planned)"]
```

## Completed Milestones

### M1 — Engine & Player Foundation
- [x] Vite + TypeScript strict (`ES2022`, `strict: true`) project setup
- [x] Rapier3D WASM physics world integration
- [x] First-person controller with WASD, sprint/stamina, crouch, flashlight, bobbing, and pointer lock
- [x] Mobile dual-joystick touch controls (`src/core/input.ts`)
- [x] Typed event bus (`src/shared/events.ts`)

### M2 — Core Loop, AI & Puzzle Chain
- [x] Night Clock (`12:00 a.m. → 4:00 a.m.`, evil hour at `3:00 a.m.`)
- [x] Enemy AI state machine (`patrol`, `investigate`, `search`, `chase`)
- [x] Enemy senses (sight cone, proximity sight, Rapier LOS raycast, hearing falloff)
- [x] 1.0m navgrid A* pathfinding + Rapier capsule sliding + evil-hour tunnel shortcuts
- [x] 5 interconnected puzzles: Garden Shed, Pump House, Control Room, Mirror House, CCTV Room
- [x] Destructible gate planks and hinged exit gates with `hammer` and `masterKey`

### M3 — Atmosphere, Rides & Rendering
- [x] Procedural PBR texture generator (`grass`, `stone`, `brick`, `wood`, `bark`, `rust`, `paint`, `rough`)
- [x] Spatial cell `InstancedMesh` scattering (`20m` cells)
- [x] Interactive rides (Carousel, Ferris wheel, Toy train, Swings)
- [x] Dynamic bats, sky dome, and capped flickering lamp pool (`maxPointLights = 6`)
- [x] Post-processing GLSL color grading shader (`EffectComposer` + `OutputPass` + `ShaderPass`)

### M4 — Audio, Map & Multi-Day Progression
- [x] Howler.js layered music & entity proximity audio (`payal.mp3`, `intense.mp3`, `backgroundmusic.mp3`, `jumpscare.mp3`)
- [x] Procedural Web Audio footsteps with surface detection (`grass`, `stone`, `wood`)
- [x] In-game park map (`src/ui/parkMap.ts`)
- [x] 3-day / 3-life survival loop (`src/core/daySystem.ts`) with temporary `sessionStorage` progress

### M5 — Wardrobes, Cutscenes & Optimization (PR #8)
- [x] Hollow enterable wardrobes with hinged doors, door creak audio, and outward slat peek
- [x] Fullscreen intro, `Hidden.mp4`, `Success.mp4`, and `Failed.mp4` cutscenes
- [x] POV distance culler (`CONFIG.renderDistance = 40`) & camera far plane tightened to `58m`
- [x] Expanded unit tests (`daySystem.test.mts`, `enemyNav.test.mts`)

## Planned Milestones

### M6 — Cross-Platform Release & Hardening
- [ ] **Poki SDK Integration** — Implement `src/platform/poki.ts` (currently empty stub)
- [ ] **Capacitor Android Packaging** — Full Android APK/AAB build pipeline with splash screen and touch tuning
- [ ] **GLB Asset Optimization** — Compress large models (e.g., `pripyat_ferris_wheel.glb` at ~29.3 MB, `gate_01.glb` at ~10.9 MB) with Draco/Meshopt and KTX2 textures
- [ ] **Hard Mode Expansion** — Build out post-secret-ending `data.hardMode` tuning (faster AI, tighter clock, fewer clues)
- [ ] **Audio Mute & Settings UI** — Expose volume slider and mute toggle persisted via `saveAudioSettings()` in `src/ui/menu.ts`
- [ ] **Expanded Automated Tests** — Add `daySystem.test.mts` and `enemyNav.test.mts` to the default `npm test` script
- [ ] **Accessibility Options** — Subtitle size toggle, reduced camera bob/grain, high-contrast prompts
- [ ] **Cloudflare Production Deployment** — Finalize static asset hosting via `wrangler.jsonc`

## Non-Goals (Current Scope)

- Online multiplayer or dedicated backend servers
- User accounts or cloud save sync
- Procedural infinite terrain outside the `140m × 140m` park bounds (`CONFIG.park = 70`)
