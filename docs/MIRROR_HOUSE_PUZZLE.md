# Mirror House Puzzle

The Mirror House contains six reflections; one is anomalous. The puzzle is
implemented in `src/puzzles/mirrorHouse.ts` and remains locked until the
Control Room emits the `power` reward.

Normal reflections follow the player's horizontal movement. The anomaly moves
in the opposite direction and has a subtle sway; its frame is also visually
distinct. The anomalous position can change every 15 seconds, and a nearby
normal mirror may briefly bluff with inverted motion. The in-room sign
describes these clues.

Choosing a normal mirror emits a noise event; repeated wrong choices make the
sound louder. Choosing the anomaly emits `puzzleSolved` with the `cctvAccess`
reward, which unlocks the surveillance room. `MirrorHousePuzzle` accepts a
fixed anomaly index and event options for deterministic tests.
