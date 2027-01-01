# Mobile Input

`src/core/input.ts` chooses its touch path using the `(pointer: coarse)` media
query. After the player starts the game, touch devices receive two pointer
joysticks: the left controls movement and the right controls camera rotation.
The right joystick integrates turn input in an animation-frame loop with a
delta-time cap.

On-screen actions provide Use, Run, Duck, Map, Diary, and Item cycling. The
button actions feed the same input state or key events used by desktop controls.
Pointer capture keeps a joystick active while the finger moves outside its pad;
pointer up and cancellation both release the input.

The desktop path uses WASD or arrow keys, Shift to run, C to crouch, E or right
mouse to use, F to toggle the torch, G to drop, Q or the mouse wheel to cycle
items, M for the map, and J for the diary. The active UI labels should remain
consistent with these mappings when controls change.
