# Rides & Landmarks

This document covers the interactive rides (`src/world/rides.ts`), underground tunnels (`src/world/tunnels.ts`), dynamic bats (`src/world/bats.ts`), park exit gates (`src/world/gates.ts`), and footpath props (`src/world/footpathDetails.ts`).

## Ride Interaction Flowchart (`RidesController`)

```mermaid
flowchart TD
    Power["puzzleSolved('power')\nOR hourChanged(>= 3)"]
    Power --> Carousel["Carousel (-16, -12)\nSpins when powered\nNoise dampening zone (r=7.5m, 0.25x loudness)"]
    Power --> Ferris["Ferris Wheel (18, -12)\nStarts spinning at 3:00 a.m.\nRiding reveals enemy within 65m"]
    Power --> Train["Toy Train (-26,4 <-> 26,4)\nFast east-west traversal\nEmits loud playerNoise!"]

    Ambient["Proximity (< 6.5m)\nOR random 7s timer"] --> Swings["Swings (14, 16)\nStartle jolt + playSwingCreak()"]
```

## Ride Mechanics Table

| Ride | Module / Export | Trigger | Gameplay Risk / Reward |
| ---- | --------------- | ------- | ---------------------- |
| **Carousel** | `merry_go_round.glb` | Powered by Control Room (`'power'`) | **Reward**: `noiseDampeningZones` masks footsteps (`0.25×` multiplier) within `7.5m` |
| **Ferris Wheel** | `pripyat_ferris_wheel.glb` | Turns automatically at `3:00 a.m.` | **Reward**: Riding elevates camera to gondola seat and reveals enemy compass direction & position on `parkMap` within `65m` |
| **Toy Train** | Procedural + rails | Player interaction / powered | **Trade-off**: Fast East↔West shortcut across park, but periodically emits loud `playerNoise` |
| **Swings** | Swing rig | Random `7s` timer or `< 6.5m` proximity | **Atmosphere**: Sudden jolt and metallic creak (`onSwingsStartle`) |

## Tunnels (`src/world/tunnels.ts`)

`createTunnels(scene, physics, ...)` builds the brick tunnel landmark near `(x: 14, z: -36 .. -48)`. During **Evil Hour** (`3:00 a.m.+`), `EnemyMovement` activates three portal links (`DEFAULT_PARK_TUNNELS`) allowing the enemy to ambush across quadrants underground.

## Dynamic Bats (`src/world/bats.ts`)

`createBats(scene, camera)` spawns animated bat flocks that periodically burst into flight every `CONFIG.batEvery` (`6` seconds) to maintain vertical movement and atmospheric dread against the moonlit sky.

## Park Gates (`src/world/gates.ts`)

Both exit gates (`z = -70` and `z = +70`) are built with:
- `gate_01.glb` visual attached to a dynamic Rapier rigid body with a revolute hinge joint anchored at `x = -2.4`.
- `rusty_lock_free.glb` visual lock and iron chain rings.
- 3 wooden barrier boards (`y = 0.72, 1.5, 2.28`) held by Rapier fixed `ImpulseJoint`s.
- 24-particle dust burst on smashing boards with `hammer` (`playWoodCrack()` + `playerNoise: 1.35`).

## Footpath Details (`src/world/footpathDetails.ts`)

`createFootpathDetails(scene)` populates small grounding props and edge dressing along the cobblestone corridors to break up straight silhouettes without blocking navigation.
