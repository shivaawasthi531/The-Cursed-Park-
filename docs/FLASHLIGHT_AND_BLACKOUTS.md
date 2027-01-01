# Flashlight and Blackouts

The first-person flashlight is created by `src/player/controller.ts` as a
camera-attached `THREE.SpotLight`, with a held flashlight model and a small
glow element. It is active only while the torch is the selected item and the
torch toggle is on. The `F` action is converted to a consumable input request
by `src/core/input.ts`.

The player listens for `powerBlackout` events and keeps the longest requested
blackout duration. During that period the torch effect is suppressed; the
event's current producer is the Control Room puzzle after two consecutive
breaker sparks. `resetForNextDay()` clears blackout and flicker state.

Power and park lamps are separate: Control Room completion restores park
lighting, while the held torch is controlled by player inventory/input state.
When changing either behavior, preserve the distinction between scene lights,
torch visibility, and the mood/flicker effects.
