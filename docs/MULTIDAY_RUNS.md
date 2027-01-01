# Multi-Day Runs

`src/core/daySystem.ts` owns the temporary run state. A run starts on Day 1 with
the torch; the maximum is three days. Remaining lives are derived from the
current day (`livesForDay`), not stored as an independent counter.

When caught before the 4:00 a.m. cutoff, Day 1 can advance to Day 2 and Day 2 to
Day 3. Being caught on Day 3 ends the run. Being caught at or after 4:00 a.m.,
or after the clock reports time up, ends the run immediately even if days
remain.

Solved rewards, inventory, selected item, clues, and page numbers are tracked
through run callbacks and persisted to session storage as a temporary snapshot.
`startFreshRun()` resets these values and clears the previous snapshot;
`endRun()` removes it. `resolveCaughtOutcome()` is a pure helper suitable for
testing boundary conditions without creating the game.

Long-lived clue/page data is a separate profile concern documented in
[SAVE_AND_PERSISTENCE.md](./SAVE_AND_PERSISTENCE.md).
