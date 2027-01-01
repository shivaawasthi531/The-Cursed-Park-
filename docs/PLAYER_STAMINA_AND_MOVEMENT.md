# Player Stamina and Movement

The player controller is in `src/player/controller.ts`; shared walk, run, and
crouch speeds and camera heights are in `src/shared/config.ts`. Input is
normalized by the controller before movement is applied through Rapier's
kinematic character controller.

Player state exposes position, crouching, running, and hidden status to other
systems. Movement drives camera bob and step-distance accumulation. The
configured step interval varies by movement mode; emitted step/noise events
allow audio and enemy sensing to respond without coupling those systems to the
controller.

Stamina is held by the `Player` instance and exposed through `getStamina()` and
`isExhausted()`. `resetForNextDay()` restores stamina, clears exhaustion, and
resets encounter/torch effects along with pose and position. Use this reset path
for a new day rather than recreating the player object.

The exact animation and stamina drain/recovery rates are implementation details
in the controller's update method; change them there and keep HUD values driven
by the existing player state/accessors.
