# Hiding & Wardrobes

`src/player/hiding.ts` manages enterable hollow wardrobes built inside the park's houses (`src/world/map.ts`), allowing the player to conceal themselves from the enemy and peek outward through louvered slats.

## Enter / Exit Sequence Diagram

```mermaid
sequenceDiagram
    participant P as Player (controller.ts)
    participant H as Hiding (hiding.ts)
    participant W as Wardrobe Door (map.ts)
    participant E as Event Bus
    participant S as EnemySenses
    participant A as Audio (sound.ts)

    Note over P,H: Player within 1.65m of wardrobe
    H-->>P: Prompt: "Press E to enter and hide in wardrobe"
    P->>H: use = true (KeyE)
    H->>W: setDoorOpen(true)
    H->>A: onDoorSound() -> playDoorCreak()
    H->>P: enterWardrobe(insideX, insideZ, facingYaw)
    P->>P: Shift +0.16m toward front, yaw = facingYaw + PI, eye = 1.52m
    H->>E: emit('playerHidden', { hidden: true })
    E->>S: handleHidden(true)
    Note over H,W: setTimeout(380ms)
    H->>W: setDoorOpen(false)

    Note over P,H: Inside wardrobe (WASD ignored; yaw ±0.75 rad)
    P->>H: use = true (KeyE)
    H->>W: setDoorOpen(true)
    H->>A: onDoorSound() -> playDoorCreak()
    H->>P: exitWardrobe(spot.x, spot.z)
    H->>E: emit('playerHidden', { hidden: false })
    E->>S: handleHidden(false)
    Note over H,W: setTimeout(650ms)
    H->>W: setDoorOpen(false)
```

## `HideSpot` Contract (`src/shared/types.ts`)

```ts
export interface HideSpot {
  x: number;
  z: number;
  insideX?: number;
  insideZ?: number;
  facingYaw?: number;
  setDoorOpen?: (open: boolean) => void;
}
```

## Design Guarantees

1. **No Accidental Ejection**: Moving WASD while hidden does **not** exit the wardrobe; only pressing `E` opens the doors and exits.
2. **True Enclosure & Outward Peek**: The player steps inside the hollow cabinet with `eye = 1.52m`, centered behind the upper louver slats. Because Three.js cameras look down `-Z`, `enterWardrobe()` adds `Math.PI` to `facingYaw` so the camera looks outward into the room instead of at the back panel.
3. **Head-Turn Clamping**: Horizontal look is clamped to `±0.75 rad` (`~43°`) and vertical pitch to `±0.42 rad` (`~24°`) so the camera cannot clip through the cabinet sides.
4. **Enemy Reaction**: When `playerHidden` becomes `true`, `EnemySenses` masks sight immediately. If the enemy was chasing, `EnemyBrain` transitions from `chase` → `search` with the shorter `hiddenSearchDurationSeconds` (`4.5s`).
5. **Torch Bleeding**: Flashlight intensity is dimmed to `55%` inside wardrobes so you can still observe the room outside.
6. **Interaction Radius**: `1.65m` Euclidean XZ distance from the wardrobe's exterior `spot.x, spot.z`.
