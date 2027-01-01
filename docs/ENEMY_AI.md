# Enemy AI (`EnemyBrain`)

`src/enemy/brain.ts` contains the pure `EnemyBrain` finite state machine plus `createEnemy(scene, physics, options)` which binds the AI to a rigged GLB model (`entity.glb`), procedural fallback mesh (used for optional `guard` role), animation blending, and unsettling behavioral quirks.

## State Machine & Decision Flowchart

```mermaid
flowchart TD
    Tick["brain.update(dt, player)"] --> Mood["Update movementSurge, silentApproach,\ntensionBoost timers"]
    Mood --> Sense["sense = senses.sense(pos, yaw, player, dt)"]
    Sense --> Catch{"!hidden && !inTunnel &&\ndist <= 1.35m && !blocked?"}
    Catch -- "Yes" --> EmitCatch["caught = true\nemit('playerCaught')"]
    Catch -- "No" --> See{"sense.canSeePlayer?"}

    See -- "Yes" --> ChaseEnter["lastKnown = player.pos\nTransition -> 'chase'\nInitial attentionPause (0.78-1.2s)"]
    See -- "No" --> PauseCheck

    ChaseEnter --> PauseCheck{"attentionPause > 0?"}
    PauseCheck -- "Yes" --> Freeze["speed = 0 (unsettling stare)"]
    PauseCheck -- "No" --> Switch{"Current State"}

    Switch -- "patrol" --> Patrol["Follow patrol waypoints\nCheck heardNoise -> investigate\nAt house interior: sweep yaw left/right"]
    Switch -- "investigate" --> Inv["Move to noise/alert pos\nWait 2.2s sweeping yaw -> search"]
    Switch -- "search" --> Srch["Sweep radius 6m around lastKnown\n7.0s (or 4.5s if hidden) -> patrol"]
    Switch -- "chase" --> Chs["Repath every 0.3s\nIf hidden -> search(4.5s)\nIf lost sight >= 2.0s -> search(7.0s)"]

    Freeze --> Prox
    Patrol --> Prox
    Inv --> Prox
    Srch --> Prox
    Chs --> Prox["Emit closest EnemyProximityPayload\nfor audio footsteps & grade danger"]
```

## Tuned Speed & Timing Table (`ENEMY_BRAIN_CONFIG`)

Player reference speeds from `CONFIG`: crouch `1.3`, walk `2.8`, run `5.4`.

| Parameter | Value | Design Effect |
| --------- | ----- | ------------- |
| `patrolSpeed` | `1.8` m/s | Faster than crouch, slower than walk |
| `investigateSpeed` | `2.7` m/s | Nearly matches player walking pace |
| `searchSpeed` | `2.2` m/s | Methodical sweep |
| `chaseSpeed` | `4.1` m/s | Forces player to sprint (`5.4`) or hide |
| `evilHourSpeedMultiplier` | `1.35×` | Evil-hour chase hits `5.54` m/s — **outpaces sprinting!** |
| `catchDistance` | `1.35` m | Enemy radius + player capsule radius |
| `investigatePauseSeconds` | `2.2` s | Head-sweep pause at noise source |
| `searchDurationSeconds` | `7.0` s | Search timeout after losing sight |
| `hiddenSearchDurationSeconds` | `4.5` s | Shorter search when player hides in wardrobe |
| `loseSightGraceSeconds` | `2.0` s | Chase continues briefly after breaking LOS |
| `repathIntervalSeconds` | `0.3` s | Chase path recalculation cadence |
| `searchSweepRadius` | `6.0` m | Radius of search sweep offsets |

## Dynamic Speed Modifiers (`speedFor`)

```ts
base * hourScale * surgeScale * visibilityScale * speedMultiplier * tensionBoost
```

- `hourScale`: `1.35` during evil hour (`>= 3:00 a.m.`), else `1.0`.
- `surgeScale`: Temporary unpredictable surges (`2.05×` in chase, `1.75×` otherwise).
- `visibilityScale`: `1.0` when actively seeing the player, `0.55` when blind.
- `tensionBoost`: Up to `1.45×` for `12s` after hearing loud noises (`loudness >= 1.0`).

## Atmospheric Behaviors

- **Attention / Stare Pauses**: Brief eerie pauses upon first spotting the player (`0.78–1.2s`) and periodic mid-chase stares (`1.1–2.8s`).
- **Silent Approach**: Periodic `2.5–7.0s` windows where enemy footstep audio cues are suppressed.
- **Haunt Relocation**: When far from the player, not chasing, and not seen, periodically relocates to a walkable spot `9–16m` from the player facing them.
- **Animation Blending**: Blends `Walk` and run clips in `entity.glb` based on `seesPlayer` while stripping root `Hips.position` drift.
- **Proximity Bus**: `onEnemyProximity(fn)` broadcasts the closest enemy's distance, state, speed, and step event to `game.ts` (danger grade) and `audio/sound.ts`.
