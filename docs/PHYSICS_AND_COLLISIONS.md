# Physics and Collisions

Rapier is initialized in `src/core/game.ts` and supplies the shared world used
by the player, park geometry, enemy movement, and exit gates. Static map
colliders are built by `src/world/map.ts`; dynamic interactions such as gate
leaves and boards are created in `src/world/gates.ts`.

## Player controller

`src/player/controller.ts` uses a kinematic position-based rigid body with a
capsule collider and Rapier character controller. The controller enables slide,
autostep, slope limits, snap-to-ground, and impulses against dynamic bodies.
The camera is not itself a physics body.

## Collision design

`ARCHITECTURE.md` documents the current collision-group masks: default world
props, hinged doors, house walls, and the enemy capsule. Keep query filters and
collision groups aligned when adding colliders; otherwise line-of-sight and
navigation may disagree with physical blocking.

The game checks the spawn area for static collider overlap during startup and
logs a warning if the spawn is obstructed. Enemy navigation can be tested
without a Rapier world using its obstacle-box options.
