# Pump House Puzzle

The Pump House puzzle in `src/puzzles/pumpHouse.ts` asks the player to open four
colored valves in ascending PSI order. The order is randomized when the puzzle
is created and displayed on the pressure plaque. The purple bypass valve is a
red herring and must remain untouched.

Each correct valve remains open temporarily; it closes after 20 seconds if the
puzzle has not been completed. A wrong valve resets the sequence and emits a
loud noise. Completing the sequence drains the tunnel and emits the
`puzzleSolved` reward `tunnel`. Interacting with the bypass also resets progress
and emits a loud event.

`PumpValvePuzzle` contains the pure sequence state machine, including explicit
solution injection and callbacks for tests. The room factory adds visual
feedback and returns an interaction function with `update(dt)` and a `puzzle`
handle.
