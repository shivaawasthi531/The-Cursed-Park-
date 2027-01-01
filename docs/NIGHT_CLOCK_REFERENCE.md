# Night Clock Reference

`src/core/clock.ts` implements `GameClock`. Its default standalone durations are
120 real seconds per hour from midnight to 3:00 a.m., followed by a slower
240-second final hour from 3:00 to 4:00 a.m. The live configuration and game
setup are in `src/shared/config.ts` and `src/core/game.ts`; consult both when
changing the playable run length.

`update(realDeltaSeconds)` advances elapsed time, emits `hourChanged` once for
each crossed integer hour, and emits `timeUp` once at the configured end. Pause,
time scale, reset, and test-only `jumpToHour` controls are methods on the
`GameClock` instance. `getHourFloat()` is useful for continuous progress;
`getHour()` returns the integer hour.

`formatHour()` floors to ten-minute display increments and formats 0 through 4
as 12:00 a.m. through 4:00 a.m. Evil hour is active at and after the configured
threshold, inclusive.
