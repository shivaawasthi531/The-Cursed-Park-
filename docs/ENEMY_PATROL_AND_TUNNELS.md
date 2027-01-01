# Enemy Patrol and Tunnels

`src/enemy/movement.ts` builds a grid-based A* route planner over the park and
uses a Rapier kinematic character controller when physics is supplied. The
default patrol visits the main paths, all five house approaches/interiors, ride
lanes, and the outer rim. House patrol points can carry an inspection pause.

House access is filtered through `canEnterHouse`; the live game keeps the CCTV
room inaccessible until its lock state changes. Doorway patrol points are
intended to reach the door, enter, inspect, and return to the side path.

Tunnel links are separate portal edges. They are disabled initially and become
available when the enemy movement system is switched into evil-hour mode. The
default set includes the brick tunnel and two cross-park service shortcuts.
`src/world/tunnels.ts` supplies the visual landmark; navigation links define
their gameplay endpoints and traversal costs.

For isolated tests, movement accepts obstacle boxes, a custom park size, grid
resolution, patrol points, tunnel links, and a start pose.
