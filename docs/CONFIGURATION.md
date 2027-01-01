# Configuration

Shared gameplay and world defaults live in `src/shared/config.ts` as `CONFIG`
and `RIDE_POSITIONS`. Prefer these values over duplicating coordinates or
movement constants in a consumer.

## Main `CONFIG` values

| Setting | Default | Meaning |
| --- | ---: | --- |
| `walk`, `run`, `crouch` | 2.8, 5.4, 1.3 | Movement speeds |
| `eyeStand`, `eyeCrouch` | 1.65, 0.95 | Camera eye heights |
| `park` | 70 | Park half-size in meters |
| `instanceCell`, `instanceMaxPerCell` | 20, 350 | Scatter batching controls |
| `fog` | 0.048 | Exponential fog density |
| `renderDistance` | 40 | Distance-culler radius |
| `spawn` | (0, 9) | Initial X/Z position |
| `stepLen` | 0.62, 1.3, 1.85 | Crouch/walk/run step intervals |
| `batEvery` | 6 | Bat activity interval in seconds |
| `hourSeconds` | 180 | Shared default game-hour duration |
| `evilHour`, `endHour` | 3, 4 | Escalation and night-end hours |

`GameClock` has its own documented default durations in `src/core/clock.ts`;
the live game may pass explicit options. See [NIGHT_CLOCK_AND_DAY_SYSTEM.md](./NIGHT_CLOCK_AND_DAY_SYSTEM.md)
before changing time behavior.

`CONFIG.houses` and `RIDE_POSITIONS` define shared world coordinates. Changes to
these are cross-system changes: map geometry, enemy routes, puzzles, and
interactions may all depend on the same positions.
