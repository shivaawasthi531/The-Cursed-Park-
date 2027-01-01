# Enemy Sensory Rules

`src/enemy/senses.ts` evaluates visibility and player noise. Default sight range
is 24m, increasing to 30m at evil hour; the vision cone is 95 degrees, with a
2.4m proximity check. A player marked hidden is not visible to the normal sight
check. Sight also requires line of sight.

When a Rapier world is supplied, line of sight uses a ray from enemy eye height
to the standing or crouched player eye height and filters to fixed colliders.
Tests can inject an unobstructed-line-of-sight callback or simple obstacle
boxes instead.

Noise events are attenuated linearly by horizontal distance. Default hearing
range is 14m, with an evil-hour multiplier of 1.6; the minimum perceived
loudness falls from 0.22 to 0.09 at that escalation. A noise is retained for
1.5 seconds, and a stronger recent sound can replace a pending one.

The event bus supplies `playerNoise`, `playerHidden`, and `hourChanged`; sensory
rules are centralized here rather than embedded in the enemy brain.
