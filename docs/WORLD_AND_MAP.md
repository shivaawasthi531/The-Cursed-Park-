# World & Map Layout

`src/world/map.ts` and `src/world/path.ts` construct the `140m × 140m` cursed amusement park (`CONFIG.park = 70`), including cobblestone main paths, side paths to all 5 houses, hollow enterable wardrobes, hinged doors, trees, benches, props, and CCTV room access gating.

## Spatial Park Map (Top-Down Schematic)

```mermaid
flowchart TB
    NGate["North Exit Gate (0, -70)"]
    CCTV["CCTV Room [-14, -48]\n8x6m (Locked until Mirror House)"]
    Tunnel["Brick Tunnel\n(14, -33 to -50)"]
    Shed["Garden Shed [-32, -26]\n6x5m (Pot Puzzle -> hammer)"]
    Pump["Pump House [34, -34]\n8x6m (Valves -> tunnel)"]
    CodePost["Cam 4 Code Board\n(-4.6, -18)"]
    Carousel["Carousel (-16, -12)\nNoise Dampening r=7.5m"]
    Ferris["Ferris Wheel (18, -12)\nEnemy Reveal r=65m"]
    Center["Central Crossroad (0, 0)"]
    TrainW["Train West (-26, 4)"]
    TrainE["Train East (26, 4)"]
    Spawn["Player Spawn (0, 9)\nBench Note 1/2 at (3, 10.2)"]
    Swings["Swings (14, 16)\nStartle r=6.5m"]
    Mirror["Mirror House [-36, 32]\n10x8m (Anomaly -> cctvAccess)"]
    Control["Control Room [32, 30]\n7x6m (Breakers -> power)"]
    SGate["South Exit Gate (0, +70)"]

    NGate --- CCTV
    NGate --- Tunnel
    CCTV --- Center
    Shed --- Carousel --- Center
    Pump --- Ferris --- Center
    CodePost --- Center
    TrainW --- Center --- TrainE
    Center --- Spawn --- SGate
    Spawn --- Swings --- Control
    Spawn --- Mirror
```

## Exact Coordinate Reference (`src/shared/config.ts`)

### Houses (`CONFIG.houses`)

| Index | Building | Center `(x, z)` | Width × Depth | Door Facing | Key Contents |
| ----- | -------- | --------------- | ------------- | ----------- | ------------ |
| `0` | Garden Shed | `(-32, -26)` | `6 × 5` m | `+z` | 4 symbol pots, instruction board |
| `1` | Pump House | `(34, -34)` | `8 × 6` m | `+z` | 4 valves + purple trap, PSI plaque |
| `2` | Control Room | `(32, 30)` | `7 × 6` m | `+z` | 5 breaker levers, wiring diagram, locker |
| `3` | Mirror House | `(-36, 32)` | `10 × 8` m | `+z` | 6 mirrors, Scrap 2/2, locker |
| `4` | CCTV Room | `(-14, -48)` | `8 × 6` m | `+z` | Live CRT monitor, key cabinet (locked initially) |

### Major Rides & Landmarks (`RIDE_POSITIONS`)

| Landmark | Position `(x, y, z)` | Special Radius |
| -------- | -------------------- | -------------- |
| Carousel | `(-16, 0, -12)` | `radius: 7.5` m (noise masking) |
| Ferris Wheel | `(18, 0, -12)` | `revealRadius: 65` m |
| Toy Train West | `(-26, 0, 4)` | Track endpoint |
| Toy Train East | `(26, 0, 4)` | Track endpoint |
| Swings | `(14, 0, 16)` | `triggerRadius: 6.5` m |

### Benches (Jumpscare Sitter Spots)

Shared between `src/world/map.ts` and `src/ui/jumpscare.ts`:
- `(3, 10.2)` (also holds Garden Shed clue note 1/2)
- `(-3, -20)`
- `(30, 3)`
- `(-42, -3)`

## Path Detection (`src/world/path.ts`)

`SIDE_PATHS` connects each house entrance to the main cobblestone cross axes (`|x| < 2` or `|z| < 2`). `onPath(x, z, margin)` is used to keep procedural trees and scatter props clear of walkable corridors.

## Surface Types (Audio Mapping)

`src/audio/footsteps.ts` maps player XZ position directly to surface audio:
- **Wood**: Inside any `CONFIG.houses` footprint
- **Stone**: Along main cross axes (`|x| < 2 || |z| < 2`)
- **Grass**: Everywhere else in the park

## Doors & Wardrobes

- **Hinged House Doors**: Open automatically for player interaction and widen enemy door-open trigger radius with motor stiffness so the enemy never jams on unlocked doorways.
- **Hollow Wardrobes**: Constructed as hollow enclosures with hinged doors, interior poses, and `setDoorOpen(open)` callbacks wired into `src/player/hiding.ts`.
- **CCTV Lock**: `map.isCctvUnlocked()` prevents both the player and enemy from entering house `4` until Mirror House grants `cctvAccess`.
