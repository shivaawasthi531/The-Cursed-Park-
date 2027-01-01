# Exit Gate Sequence

`src/world/gates.ts` creates the north and south exit gates. Each gate has a
dynamic hinged leaf, a visible lock, and three physics-connected boards.
Breaking the boards releases their joints and applies impulses, with a dust
burst and a loud `playerNoise` event.

The intended item sequence is:

1. Solve the Garden Shed puzzle to obtain the hammer.
2. Equip the hammer and use it on the gate boards.
3. Solve the CCTV sequence and collect the master key.
4. Equip the master key and use it on the gate lock.
5. Move the gate leaf far enough for its hinge angle to cross the escape
   threshold.

Gate interactions emit clue notes describing the next step. Board-breaking and
key use are routed through the shared `itemUsed` event; keep target identifiers
(`gatePlanks` and `gateLock`) consistent across inventory and gate code.
