# Debugging and Stats

`src/ui/stats.ts` exposes renderer and frame statistics for the in-game
developer overlay. In development, F3 toggles the display. The game loop also
reports distance-culler visibility counts, which can help distinguish draw
work from other frame costs.

The culler API returns `{ visible, culled, total }`; the stats module receives
the renderer and scene for telemetry. Startup also checks the player spawn
against nearby fixed physics colliders and emits a warning if the spawn is
obstructed.

For gameplay logic, prefer the existing headless tests and injected callbacks
in `src/core/clock.ts`, `src/core/daySystem.ts`, puzzle state machines, enemy
senses, and enemy movement. This avoids launching the rendered game for pure
state-transition changes.

The debug overlay is not a player-facing support interface. Keep diagnostic
data lightweight and avoid adding per-frame allocations to telemetry paths.
