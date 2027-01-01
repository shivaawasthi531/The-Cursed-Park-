# CCTV and Master Key

`src/puzzles/cctvRoom.ts` builds a four-camera surveillance desk and renders the
selected view to a `320 x 180` offscreen target. The target receives a
night-vision-style CRT shader. Rendering is throttled and skipped when the
player is more than 12m from the room.

The Mirror House `cctvAccess` reward unlocks the room's master-key cabinet.
Camera 4 shows a randomized three-digit code on a board near the north path.
While viewing that camera, pressing Use records the code as a clue. The player
can then use the code-dependent cabinet state to take the master key reward.

Interacting with the monitor triggers a temporary alert that directs the enemy
to the room. Camera changes update the active feed and label. The room can be
entered only after the mirror anomaly is solved, as enforced by the map and
enemy-house access callbacks.
