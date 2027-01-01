# Maintainers

This file lists the active maintainers of **The Cursed Park** and the subsystem ownership map for routing reviews and questions.

## Core Maintainers

| Name | Role | GitHub |
| ---- | ---- | ------ |
| Shiva Awasthi | Project Owner & Lead Developer | [@shivaawasthi531](https://github.com/shivaawasthi531) |
| Samarth Sharma | Co-Developer & Maintainer | — |

## Subsystem Ownership Map

```mermaid
flowchart LR
    Maintainers["Maintainers\nShiva Awasthi & Samarth Sharma"]
    Maintainers --> Core["Core & Loop\nsrc/core/ · src/shared/"]
    Maintainers --> Gameplay["Player, Enemy & Puzzles\nsrc/player/ · src/enemy/ · src/puzzles/"]
    Maintainers --> World["World, Render & Audio\nsrc/world/ · src/render/ · src/audio/"]
    Maintainers --> Platform["UI, Platform & Ops\nsrc/ui/ · src/platform/ · wrangler.jsonc"]
    Maintainers --> Tests["Tests & Docs\ntests/ · docs/"]
```

| Path | Scope | Notes |
| ---- | ----- | ----- |
| `src/core/`, `src/shared/` | Game loop, clock, day system, input, event bus, config | Cross-cutting contract changes require joint review |
| `src/player/` | Controller, wardrobe hiding, inventory | Verify Rapier collision and pointer-lock behavior |
| `src/enemy/` | AI brain, senses, navgrid A*, test enemy | Run `tests/enemyNav.test.mts` on changes |
| `src/puzzles/` | All 5 park puzzles | Run `tests/chain.test.mts` and `tests/house.test.mts` |
| `src/world/` | Map, rides, gates, tunnels, lighting, sky, bats, PBR | Check POV culler & draw-call impact |
| `src/render/` | Color grade shader & distance culler | Test both WebGL2 and fallback paths |
| `src/audio/` | Howler.js layers & procedural footsteps | Verify mute/volume and browser autoplay unlock |
| `src/ui/` | HUD, menus, diary, park map, transitions, scares | Verify desktop & mobile touch viewports |
| `src/platform/` | Capacitor Android, CrazyGames SDK, Poki stub | Keep SDK calls safely guarded & non-blocking |
| `public/models/`, `*.mp3`, `*.mp4` | 3D models, audio tracks, cutscenes | Confirm license provenance and bundle size |
| `tests/` | Automated unit tests | Must remain fast and headless-compatible |

## Escalation Flow

1. Routine pull requests and questions: tag repository maintainers in the PR/issue.
2. Security reports: follow private disclosure in [SECURITY.md](./SECURITY.md).
3. Code of Conduct incidents: contact repository owner Shiva Awasthi privately.

## Becoming a Maintainer

Contributors who consistently submit well-tested PRs, review community contributions thoughtfully, and demonstrate strong familiarity with the codebase and performance constraints may be invited by existing maintainers to join as a maintainer.
