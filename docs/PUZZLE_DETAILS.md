# Puzzle Details

Detailed mechanics, coordinates, randomization, and failure modes for all five puzzle modules under `src/puzzles/`.

## 1. Garden Shed (`src/puzzles/gardenShed.ts`)

- **House**: `CONFIG.houses[0]` — center `(-32, -26)`, size `6×5`.
- **Symbols**: `['○', '△', '✣', '◇', '☾']` (5 symbols, 4 pots shuffled uniquely per run).
- **Split Clues**:
  - `garden-order-1` on bench near spawn `(3, 0.82, 10.2)` — reveals Pot `#1` and `#3`.
  - `garden-order-2` on Mirror House floor `(-38.5, 0.12, 33.8)` — reveals Pots `#2` & `#4` (explicitly naming `#4`).
- **Interaction**: Pressing `E` near a pot cycles its symbol index modulo 5. Setting the matching symbol reports `"A soft click! Pot #N is set."`.
- **Reward**: Emits `puzzleSolved` with `{ reward: 'hammer' }`.

## 2. Pump House (`src/puzzles/pumpHouse.ts`)

- **House**: `CONFIG.houses[1]` — center `(34, -34)`, size `8×6`.
- **Pure Logic Class**: `PumpValvePuzzle` (exported for unit tests).
- **Valves**: Red (`0`), Amber (`1`), Blue (`2`), Green (`3`) + purple red-herring bypass trap at `x = 37.3`.
- **PSI Plaque**: Mounted on the right wall at `(37.82, 2.02, -33.8)`. Pressures are generated ascending along the randomized solution: `18 + index * 17 + rand(0..4)` PSI.
- **Decay Timer**: Each open valve automatically bleeds out and closes after `DECAY_SECONDS = 20`.
- **Failure Modes**:
  - Wrong valve order → resets all valves, flashes bulbs red (`1.0s`), emits `playerNoise` (`1.25`).
  - Purple bypass valve → full reset, emits `playerNoise` (`1.35`).
- **Reward**: Emits `puzzleSolved` with `{ reward: 'tunnel' }`, turning the pressure bar green (`0x34d399`).

```mermaid
flowchart LR
    Read["Read PSI Plaque\n(Right Wall)"] --> Order["Turn Valves\nLowest PSI -> Highest"]
    Order --> Timer{"Each open < 20s?"}
    Timer -- "No" --> Bleed["Valve snaps shut"]
    Bleed --> Order
    Timer -- "Yes" --> Correct{"Matches solution\n& not purple?"}
    Correct -- "No" --> Reset["Reset all + noise 1.25-1.35"]
    Reset --> Order
    Correct -- "Yes" --> All{"All 4 open?"}
    All -- "No" --> Order
    All -- "Yes" --> Done["emit puzzleSolved('tunnel')"]
```

## 3. Control Room (`src/puzzles/controlRoom.ts`)

- **House**: `CONFIG.houses[2]` — center `(32, 30)`, size `7×6`.
- **Pure Logic Class**: `ControlRoomPuzzle`.
- **Breakers (5)**: `Main Feed` (`0`), `Carousel Line` (`1`), `Ferris Coil` (`2`), `Mirror Wing` (`3`), `Park Lights` (`4`).
- **Safe Intervals**: `[1.2, 1.2, 1.2, 4.0, 1.2]` s (only enforced when Pump House cooling `'tunnel'` is **not** solved yet).
- **Wiring Diagram**: Displays the randomized `1 → 5` sequence on canvas at `(34.15, 1.85, 27.38)`.
- **Special Effects**:
  - Flipping `Park Lights` (`id = 4`) emits `lightsRestored`.
  - Wrong order or too-fast flip resets all breakers, triggers ember particle burst (`24` points), flashes strobe red, emits `playerNoise(1.35)`.
  - **2 consecutive sparks** emit `powerBlackout({ duration: 5 })` (kills flashlight for 5 seconds).
- **Reward**: Emits `puzzleSolved` with `{ reward: 'power' }`.

## 4. Mirror House (`src/puzzles/mirrorHouse.ts`)

- **House**: `CONFIG.houses[3]` — center `(-36, 32)`, size `10×8`.
- **Pure Logic Class**: `MirrorHousePuzzle`.
- **Locked Until**: `puzzleSolved` with `{ reward: 'power' }`.
- **Mirrors (6)**: Spaced along `z = 28.45` (`x = -40.25 .. -31.75`).
- **Anomaly Tells**:
  1. Reflection moves **inverted** (`-relative * 0.55`) plus sine jitter & head tilt.
  2. Frame swaps to tarnished green PBR material (`anomalyFrameMat`).
- **Dynamic Trickery**:
  - Anomaly swaps to a different mirror every `15s`.
  - A decoy mirror briefly bluffs inverted motion for `0.65s` every `4.2–6.7s`.
- **Failure Modes**: 1st wrong pick emits `playerNoise(0.4)`; 2nd+ emits `playerNoise(1.4)`.
- **Reward**: Emits `puzzleSolved` with `{ reward: 'cctvAccess' }`, turning the solved mirror gold (`0xd4a020`).

## 5. CCTV Room (`src/puzzles/cctvRoom.ts`)

- **House**: `CONFIG.houses[4]` — center `(-14, -48)`, size `8×6`.
- **Cameras (4)**:
  1. `CAM 1: NORTH GATE`
  2. `CAM 2: SOUTH GATE`
  3. `CAM 3: WEST PARK`
  4. `CAM 4: CODE WALL` — aimed at the grounded wooden code post at `(-4.6, 1.45, -18)`.
- **CRT Shader**: Offscreen `WebGLRenderTarget(320, 180)` passed through barrel distortion, chromatic aberration, night-vision luma boost, scanlines, and grain.
- **Throttling**: Renders at `~10 fps` (`renderCooldown = 0.1s`) and only when player is within `12m` (outer guard in `game.ts`: `16m`).
- **Alert Hazard**: Inspecting the TV displays the blood-red banner `"She is coming to check — Hide!!"` and emits `cctvAlert`, directing `realEnemy.brain.alertTo(...)` to the CCTV doorway.
- **Code & Cabinet**: Press `E` on `CAM 4` with `cctvAccess` to log the random 3-digit code (`100–998`), revealing the golden master key inside the cabinet.
- **Reward**: Pressing `E` at the cabinet emits `puzzleSolved` with `{ reward: 'masterKey' }`.
