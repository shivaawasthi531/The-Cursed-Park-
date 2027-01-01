# Footstep and Noise Flow

Player movement produces two related but distinct events. `Player` emits
`playerStep` for audio timing and `playerNoise` for enemy hearing whenever the
distance-based stride threshold is crossed. Step stride depends on crouch, walk,
or run; the noise loudness values are 0.1, 0.4, and 1.0 respectively. A hard
landing can emit an additional noise event.

`src/audio/sound.ts` listens for `playerStep` and plays a short procedural
footstep when audio has been started and movement is not idle. The game loop
updates the audio movement mode from the current player state. The enemy
sensory system listens to `playerNoise`, applies distance falloff and a
threshold, then keeps a short-lived perceived-noise record.

Puzzle mistakes, gate boards, rides, and other world actions can emit noise
without generating a footstep. Keep those signals on `playerNoise`; do not
trigger step audio to represent a non-footstep sound.
