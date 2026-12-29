# The Cursed Park: Escape Before 4

A first-person spooky escape and puzzle game for the browser. Arav wakes up in a locked, abandoned park at midnight. He has no weapons. He must find a hammer, a door lock and the master key, and get out before 4 a.m.

> **Status:** early development. Player, park and several puzzles are written. The real enemy, night clock, sound and remaining puzzles are still to come.

## Features

- First-person walking, running, crouching and hiding
- 140 × 140 m park with trees, houses, gates and pole lights
- Textures generated in code, full moon, night shadows and fog
- Garden shed puzzle, tunnel, gate lock, diary pages and endings
- Bats that fly off every 6 seconds
- Built-in performance overlay

## Tech stack

TypeScript, Three.js, Rapier (physics) and Vite. No backend. Howler.js (audio) and Capacitor (Android) are planned.

## Getting started

You need [Node.js](https://nodejs.org) 20 or newer and Git.

```bash
git clone https://github.com/shivaawasthi531/cursed-park.git
cd cursed-park
npm install
npm run dev
```

Open the local URL shown in the terminal.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build into `dist/` |

## Controls

| Action | Key |
| --- | --- |
| Move / look | WASD / mouse |
| Run / crouch | Shift / C |
| Use, hide, open | E |
| Diary / pause | J / P |
| Performance overlay | ` (backquote) |

Touch screens currently support moving and looking only.

**Development test keys:** `K` fakes the tunnel drain and master key puzzles. `T` triggers the 4 a.m. ending.

## How to play

1. Match the plants at the garden shed to the sign to get the hammer.
2. Drain the tunnel (`K` for now), break the boards and take the door lock.
3. Get the master key (`K` for now).
4. Fit the lock and unlock the north or south park gate.

Find all four diary pages before escaping for the secret ending.

## Project structure

```
src/
  main.ts      entry point
  shared/      events, types, config
  core/        game loop, input, save
  player/      controller, hiding, inventory
  enemy/       enemy behaviour
  puzzles/     area puzzles
  world/       map, tunnels, gates, sky, textures, bats
  ui/          HUD, menu, diary, stats
  platform/    CrazyGames and storage
```

Gameplay settings such as speed, fog and park size are in `src/shared/config.ts`.

## Architecture

Modules owned by different people talk through the event bus in `src/shared/events.ts`: `playerNoise`, `playerHidden`, `playerCaught`, `hourChanged`, `timeUp`, `puzzleSolved` and `itemUsed`.

## Roadmap

- [ ] Enemy AI with patrol, search, chase and pathfinding
- [ ] Night clock and 3 a.m. evil hour
- [ ] Pump house, control room and mirror house puzzles
- [ ] Rides, lighting effects and sound
- [ ] Touch action buttons
- [ ] Poki support, Android build and ads
- [ ] Hard mode

## Known limitations

- The test enemy (`enemy/testEnemy.ts`) sees and walks through walls.
- The clock stays at 12:00 until the night clock is built.
- Hard mode is saved as unlocked but changes nothing yet.

## Contributing

1. Fork the repository, or create a branch if you are a collaborator.
2. Name the branch `feat/...` or `fix/...`.
3. Run `npm run build` before committing.
4. Open a pull request that says what changed and how you tested it.

Keep files small, use events between modules, and add only original art and sound. Report bugs through GitHub Issues with your browser, steps to reproduce and any console errors.

## Team

- [Shiva Awasthi](https://github.com/shivaawasthi531): player, world, UI and platform
- Second member: enemy, clock, rides, lighting, audio and puzzles

## License

[MIT](LICENSE)
