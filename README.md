<div align="center">

<img src="docs/banner.svg" alt="The Cursed Park: a moonlit amusement park with a veiled figure on the path" width="100%">

<br>

<img src="docs/icon.svg" alt="The Cursed Park icon" width="110">

### The gates are locked. The park is awake.

A first-person 3D horror-puzzle game that runs in your browser.

[![Play now](https://img.shields.io/badge/▶_PLAY_NOW-8B0000?style=for-the-badge)](https://the-cursed-park.shivaawasthi531.workers.dev)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Rapier](https://img.shields.io/badge/Rapier-physics-ff6b6b?style=flat-square)
![Howler.js](https://img.shields.io/badge/Howler.js-audio-ffca28?style=flat-square)

[The Night](#-the-night) · [Features](#-features) · [Get started](#get-started) · [Controls](#controls) · [Team](#-team)

</div>

---

## 🌕 The night

> *Everyone in town has heard about the old park. By day, the only one inside is a harmless madman who talks to the empty swings. Nobody asks what he becomes at night.*

Arav wakes on a cold bench as the clock strikes twelve. The gates are locked and something is moving through the fog. Find what you need and get out before **4:00 a.m.**

| 🕛 12–1 a.m. | 🕐 1–3 a.m. | 🕒 3–4 a.m. | 🕓 4 a.m. |
|:---:|:---:|:---:|:---:|
| Learn the park | Search and solve | **Evil hour** | The gates vanish |

## 🔦 Features

| | |
|---|---|
| 🎡 **A park to explore** | Fog, moonlight, pole lamps, houses, rides and tunnels |
| 👁️ **Something is listening** | It patrols, investigates sounds and gives chase |
| 🧩 **Linked puzzles** | Garden shed, control room, pump house and mirror house |
| 🩸 **Horror moments** | Sudden encounters, sound cues and cinematic colour grading |
| 📖 **Two endings** | Find all four diary pages to change how it ends |
| 📱 **Desktop and touch** | Mouse and keyboard, or on-screen controls |

> **Status:** in active development.

---

## Get started

### Requirements

- [Node.js](https://nodejs.org/) 20 or newer
- npm (included with Node.js)
- A modern browser with WebGL support

### Run locally

```bash
git clone https://github.com/shivaawasthi531/The-Cursed-Park-.git
cd The-Cursed-Park-
npm install
npm run dev
```

Open the local URL printed by Vite. Click **Start** in the game to begin. The
first interaction also enables game audio in browsers that restrict autoplay.

### Production build

```bash
npm run build
```

The build runs the TypeScript check and creates the production site in `dist/`.

## Controls

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move | `W` `A` `S` `D` | Left virtual stick |
| Look | Mouse | Right virtual stick |
| Run | Hold `Shift` | Hold **RUN** |
| Crouch | Hold `C` | **DUCK** |
| Interact | `E` | **USE** |
| Open / close diary | `J` | **DIARY** |
| Pause | `P` or release pointer lock | — |

On desktop, click **Start** to enter the game and lock the pointer. Press
`Esc` to release it and pause. Click **Resume** to return.

## How to play

1. **Explore carefully.** Look around the park and search its buildings for
   tools, clues, and routes forward.
2. **Use stealth.** Crouch to move quietly and hide when the entity is close.
   Running is faster, but makes more noise.
3. **Follow the puzzle chain.** The control room restores power for the mirror
   house; the pump house and tunnels provide another route to essential items.
   Use what you find to open the exit.
4. **Watch the clock.** Make it to the gate before 4 a.m. Collect all four
   diary pages if you want to uncover the alternate ending.

## Technology

| Area | Tools | Role |
|---|---|---|
| Rendering | Three.js | Real-time 3D scene, camera, materials, and lighting |
| Physics | Rapier 3D | Character movement, collision, and world physics |
| Language | TypeScript | Game systems and application logic |
| Development and build | Vite | Local development server and production bundling |
| Audio | Howler.js | Music, movement loops, ambience, and sound effects |
| Platform integration | CrazyGames SDK | Optional game-platform lifecycle integration |

The game runs client-side in the browser. The world, gameplay systems, and
audio are organized as small modules rather than relying on a game-engine
editor or a required application server.

## Project map

```text
src/
├── audio/       Music, ambience, footsteps, and sound effects
├── core/        Game startup, frame loop, input, clock, and save data
├── enemy/       Enemy senses, movement, and behavior
├── platform/    Optional platform SDK integration
├── player/      Player controller, hiding, and inventory
├── puzzles/     Control room, garden shed, mirror house, and pump house
├── render/      Cinematic color grading and post-processing
├── shared/      Shared configuration, events, and types
├── ui/          HUD, diary, menus, map, stats, and jumpscare
└── world/       Park map, lighting, sky, rides, tunnels, and gates
```

## Development

```bash
npm run dev      # Start the Vite development server
npm run build    # Type-check and create the production build
```

### Helpful notes

- **No sound?** Click or tap the game once; browsers may block audio before a
  user gesture.
- **Mouse look is unavailable?** Use a browser that supports Pointer Lock, then
  click **Start** to request it.
- **Black screen or rendering issues?** Check that browser hardware
  acceleration and WebGL are enabled and that your graphics drivers are up to
  date.
- **Testing a change?** Run `npm run build` before submitting it.

## 🤝 Team

| [Shiva Awasthi](https://github.com/shivaawasthi531) | Samarth Sharma |
|:---:|:---:|
| Player, world, UI, platform | Enemy, clock, rides, audio, puzzles |

<div align="center">

**Don’t look back.**

</div>
