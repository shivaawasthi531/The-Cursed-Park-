# Garden Shed Puzzle

The Garden Shed puzzle is implemented in `src/puzzles/gardenShed.ts`. Four pots
must be rotated to match a randomized four-symbol goal. The puzzle uses five
symbols; each interaction advances one pot to its next symbol, and a soft
confirmation prompt appears when that pot reaches its target. Setting all four
emits `puzzleSolved` with the `hammer` reward.

Two clue fragments reveal the goal: one is near the spawn bench and the other
is on the Mirror House floor. The shed's instruction board explains the split
and identifies the pots by number. Clue collection emits `clueFound` events,
which feed inventory and diary/run-progress systems.

The returned interaction function accepts player position and a use flag and
returns the current prompt. Pot selection is based on proximity, so keeping the
world coordinates aligned with the house map and clue placements is essential.
