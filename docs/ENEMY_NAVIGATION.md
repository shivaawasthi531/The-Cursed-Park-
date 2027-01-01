# Enemy Navigation (`EnemyMovement`)

`src/enemy/movement.ts` provides 1.0 m grid-baked A* pathfinding, Rapier3D kinematic capsule sliding, clean house doorway routing, stuck recovery, and evil-hour underground tunnel shortcuts.

## Navigation & Pathing Flowchart

```mermaid
flowchart TD
    Dest["setDestination(target, allowTunnels)"] --> Locked{"Target inside\nlocked house?"}
    Locked -- "Yes" --> Clear["clearPath(), return false"]
    Locked -- "No" --> DoorCheck{"Crossing house\nboundary?"}

    DoorCheck -- "Exiting house" --> ExitChain["Chain: insideDoor -> door -> outsideDoor\n+ A* to target"]
    DoorCheck -- "Entering unlocked house" --> EnterChain["A* to outsideDoor\n+ door -> insideDoor -> target"]
    DoorCheck -- "Same space" --> DirectAStar["A* FindPath(pos, target)\n(includes tunnel portals if evil hour)"]

    ExitChain --> Step["update(dt, speed)"]
    EnterChain --> Step
    DirectAStar --> Step

    Step --> InTunnel{"Traversing tunnel?"}
    InTunnel -- "Yes" --> WaitT["Countdown timer\nTeleport to exit on complete"]
    InTunnel -- "No" --> Move["Rapier KCC computeColliderMovement\n(slide + autostep 0.28m)"]
    Move --> StuckCheck{"Progress < 18% of step?"}
    StuckCheck -- "Near unlocked door\n(< 1.6s)" --> WaitDoor["Pause for hinged door swing"]
    StuckCheck -- "Near locked door" --> EndPath["clearPath(), stuck=true"]
    StuckCheck -- "Other obstacle" --> Nudge["Tangent nudge\nAfter 0.6s inside house: pull to center\n& exit through doorway"]
    StuckCheck -- "Moving OK" --> Clamp["Clamp to [-69, 69]\nAdvance cursor within 0.34m"]
```

## Navgrid Baking

- **Bounds**: Half-size `CONFIG.park = 70` m with half-cell shift (`0.5` m) so integer world coordinates (`0`, `-32`, `34`, `32`, `-36`, `-14`) land dead-center inside cells.
- **Resolution**: `cellSize = 1.0` m (`141 × 141` grid), aligned cleanly with `1.4` m house doorways.
- **Agent Radius**: `agentRadius = 0.36` m inflation.
- **Rapier Probe**: `Cuboid(0.36, 0.65, 0.36)` centered at `y = 1.05` (clears floors/doorsteps at `y < 0.40`; blocks walls, trees, poles, lockers).
- **Physics Capsule**: `capsule(0.54, 0.32)` at `ENEMY_BODY_Y = 0.88`, collision group `(0x0008 << 16) | 0xFFFF`.

## Full Park Patrol Cycle (`buildDefaultParkPatrol`)

The default patrol loop covers:
1. Main North-South & East-West cobblestone paths
2. All 5 side paths leading to the houses
3. Interior inspection checkpoints inside every unlocked house (`inspectSeconds: 3.2` for head-sweeping)
4. Outer ride lanes (Carousel, Ferris wheel, Swings)

When a house door is locked (e.g., CCTV Room `houseIndex === 4` before `map.isCctvUnlocked()`), `getNextPatrolPoint()` skips interior/doorway waypoints cleanly.

## Evil-Hour Tunnel Shortcuts (`DEFAULT_PARK_TUNNELS`)

Enabled **only** when `hour >= 3` (`setTunnelsEnabled(true)`):

| Tunnel ID | Portal A | Portal B | A* Cost |
| --------- | -------- | -------- | ------- |
| `brick-tunnel-north` | `(14, 0, -33)` | `(14, 0, -50)` | `6` |
| `service-tunnel-nw-se` | `(-22, 0, -18)` | `(22, 0, 18)` | `14` |
| `service-tunnel-sw-ne` | `(-22, 0, 18)` | `(22, 0, -18)` | `14` |

Traversal hides the enemy underground for `max(0.5, 2.2 / max(1, speed))` seconds and disables catching while inside.
