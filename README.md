<div align="center">

# THE CURSED PARK

### The gates are locked. The park is awake. Make it out before 4 a.m.

An atmospheric, first-person 3D horror-puzzle game built for the browser.
Explore a fog-covered amusement park, find a way through its locked attractions,
and decide how much of its story you are willing to uncover.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-r170-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Rapier](https://img.shields.io/badge/Physics-Rapier-FF6B6B?style=flat-square)](https://rapier.rs/)
[![Howler.js](https://img.shields.io/badge/Audio-Howler.js-FFCA28?style=flat-square)](https://howlerjs.com/)

[Getting Started](#get-started) ·
[The Night](#-the-night) ·
[Controls](#-controls) ·
[Technology](#-technology) ·
[Development](#-development)

</div>

---

## The night

You wake in an abandoned park at midnight. The exit is sealed, the attractions
hide more than rust, and something is moving through the grounds. Search the
park, solve its mechanisms, and reach the gate before **4:00 a.m.**

The clock advances at three real minutes per in-game hour, giving you about
twelve minutes to survive the night. At **3:00 a.m.**, the park enters its
most dangerous hour.

### Explore. Listen. Keep moving.

- **A first-person 3D park** — roam a 140 × 140 metre environment filled with
  paths, buildings, rides, gates, fog, and night lighting.
- **Stealth and survival** — walk, run, crouch, and use hiding places. Your
  movement makes noise; the entity can investigate sounds and pursue you.
- **Interconnected puzzles** — search the garden shed, restore power, study the
  mirror house, work through the pump house, and explore the tunnels.
- **A changing threat** — the enemy patrols, investigates, searches, and chases.
  Environmental audio and proximity cues help build tension.
- **Cinematic horror moments** — atmospheric grading, a looming shadow
  encounter, and a one-shot jumpscare sting.
- **A story worth searching for** — collect diary pages. Finding all four before
  you escape changes the ending.
- **Desktop and touch controls** — keyboard and mouse on desktop; virtual
  movement and action controls on touch devices.

> **Development status:** This is an actively evolving game project. Game
> content, balance, and browser support may change as development continues.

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

## Contributing

Contributions and bug reports are welcome. For a change:

1. Fork the repository and create a focused branch.
2. Keep changes consistent with the existing TypeScript modules and game
   architecture.
3. Run `npm run build`.
4. Open a pull request with a concise description and steps to verify the
   change.

---

<div align="center">

**The park closes at four. Find the gate before it does.**

</div>
