# Contributing to The Cursed Park

Thank you for your interest in contributing to **The Cursed Park**! This guide covers local setup, workflow, testing, coding expectations, and how to submit pull requests.

## Contribution Workflow

```mermaid
flowchart TD
    A["Pick or Open an Issue"] --> B["Fork & Clone Repository"]
    B --> C["Create Feature Branch\n(feat/..., fix/..., docs/...)"]
    C --> D["Install Dependencies\n(npm install)"]
    D --> E["Implement Focused Changes"]
    E --> F["Run Tests & Build\n(npm test && npm run build)"]
    F --> G{"All Checks Pass?"}
    G -- "No" --> E
    G -- "Yes" --> H["Commit Using Conventional Format"]
    H --> I["Open Pull Request to main"]
    I --> J["Code Review & Feedback"]
    J --> K{"Approved?"}
    K -- "Changes Requested" --> E
    K -- "Yes" --> L["Merge into main"]
```

## Prerequisites

- **Node.js** (latest LTS recommended)
- **npm** (repository uses `package-lock.json`)
- **Git**
- A modern WebGL2-capable browser (Chrome, Edge, Firefox)

## Local Setup

```bash
git clone https://github.com/shivaawasthi531/The-Cursed-Park-.git
cd The-Cursed-Park-
npm install
npm run dev
```

Useful npm scripts defined in `package.json`:

| Command | Purpose |
| ------- | ------- |
| `npm run dev` | Starts Vite development server with HMR and `import.meta.env.DEV` debug keys |
| `npm run build` | Type-checks with `tsc --noEmit` and builds production bundle with `vite build` |
| `npm test` | Runs unit tests via `tsx` (`input`, `move`, `map`, `chain`, `loop`, `house`) |

You can also run the additional test files directly:

```bash
npx tsx tests/daySystem.test.mts
npx tsx tests/enemyNav.test.mts
```

## Repository Boundaries

Keep changes cleanly scoped to the right subsystem:

- `src/core/` — Game bootstrap, animation loop, clock, day/lives system, input, saves
- `src/player/` — First-person controller, wardrobe hiding, inventory
- `src/enemy/` — AI state machine (`brain.ts`), senses (`senses.ts`), navgrid & A* (`movement.ts`)
- `src/puzzles/` — The 5 park puzzles (Garden Shed, Pump House, Control Room, Mirror House, CCTV Room)
- `src/world/` — Park layout, rides, gates, tunnels, lighting, sky, bats, models, textures, instancing
- `src/render/` — Post-processing color grade (`grade.ts`) and POV distance culler (`culler.ts`)
- `src/audio/` — Howler.js music/SFX manager (`sound.ts`) and procedural footsteps (`footsteps.ts`)
- `src/ui/` — HUD, menus, diary, park map, subtitles, jumpscare, transitions, loading, stats
- `src/platform/` — Capacitor Android storage, CrazyGames SDK, Poki stub
- `src/shared/` — Config constants, typed event bus, shared interfaces
- `tests/` — Headless TypeScript unit tests (`.mts`)

## Commit Message Convention

Match the repository's existing Conventional Commits style:

```text
<type>(<scope>): <concise imperative summary>
```

Examples from this repository's history:
- `feat(core): wire distance culler, CCTV gate, and intro/ending videos`
- `fix(enemy): widen doorway proximity check and door wait timer`
- `feat(world): rebuild wardrobes as hollow enclosures with hinged doors`
- `assets(video): add Success ending cutscene`
- `tests: add unit tests for enemy patrol and doorway navigation`
- `docs: add ARCHITECTURE.md`

Allowed types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `assets`, `chore`.

## Pull Request Checklist

Before opening a PR against `main`:

- [ ] Changes stay focused on a single feature, fix, or documentation topic.
- [ ] `npm run build` succeeds with zero TypeScript (`strict: true`) or Vite errors.
- [ ] Relevant unit tests pass (`npm test` plus `daySystem.test.mts` / `enemyNav.test.mts`).
- [ ] New subsystems emit/consume typed events from `src/shared/events.ts` rather than tight coupling.
- [ ] Performance budgets are respected (minimal POV culling, capped `PointLight` count, no per-frame allocations inside tight loops).
- [ ] No large unintended binary files, secrets, or generated `dist/` artifacts are committed.
- [ ] Code adheres to `docs/CODE_STYLE.md` and community guidelines in `CODE_OF_CONDUCT.md`.

## Reporting Bugs & Proposing Features

- For bugs: include browser/OS, reproduction steps, console errors, and whether `F3` debug HUD showed an exception.
- For feature ideas: describe how the feature fits into the 12:00 a.m. – 4:00 a.m. loop, event bus, and performance budget.
- For security issues: follow `SECURITY.md` instead of opening a public issue.
