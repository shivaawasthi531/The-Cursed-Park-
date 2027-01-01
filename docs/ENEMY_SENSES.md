# Enemy Senses (`EnemySenses`)

`src/enemy/senses.ts` implements the pure sensory perception system for the entity, fusing vision cone checks, proximity detection, Rapier3D line-of-sight raycasts, and distance-attenuated hearing.

## Sensory Pipeline Flowchart

```mermaid
flowchart TD
    subgraph Vision["Vision Check"]
        H{"playerHidden?"}
        H -- "Yes" --> Blind["canSeePlayer = false"]
        H -- "No" --> Dist{"dist <= sightRange?\n(24m normal / 30m evil)"}
        Dist -- "No" --> Blind
        Dist -- "Yes" --> Cone{"|angleDiff| <= 47.5°\nOR dist <= 2.4m?"}
        Cone -- "No" --> Blind
        Cone -- "Yes" --> LOS{"hasLineOfSight()\n(Rapier raycast / AABB / custom)"}
        LOS -- "Blocked" --> Blind
        LOS -- "Clear" --> See["canSeePlayer = true"]
    end

    subgraph Hearing["Hearing Check (playerNoise event)"]
        N["Noise(pos, loudness)"] --> Falloff["falloff = max(0, 1 - dist / range)\nperceived = loudness * falloff"]
        Falloff --> Thresh{"dist <= range &&\nperceived >= threshold?"}
        Thresh -- "No" --> Ignore["Ignored"]
        Thresh -- "Yes" --> Replace{"No pending OR louder\nOR old > 0.5s?"}
        Replace -- "Yes" --> Store["Store pendingNoise\n(expires after 1.5s)"]
    end
```

## Sensory Parameters (`ENEMY_SENSE_CONFIG`)

| Parameter | Normal Hours (`12–3 a.m.`) | Evil Hour (`3–4 a.m.`) | Notes |
| --------- | -------------------------- | ---------------------- | ----- |
| `sightRange` | `24` m | `30` m | Tuned for park fog |
| `visionConeDegrees` | `95°` (`±47.5°`) | `95°` (`±47.5°`) | Full horizontal arc |
| `proximitySightRange` | `2.4` m | `2.4` m | 360° close awareness |
| `enemyEyeHeight` | `1.75` m | `1.75` m | Raycast origin offset |
| `hearingBaseRange` | `14` m | `22.4` m (`1.6×`) | Attenuates linearly |
| `hearingThreshold` | `0.22` | `0.09` | Player crouch `0.1`, walk `0.4`, run `1.0` |
| `noiseMemorySeconds` | `1.5` s | `1.5` s | Pending noise TTL |

## Hearing Examples (Normal Hours vs. Evil Hour)

- **Crouching (`loudness = 0.1`)**: Unheard during normal hours (`0.1 < 0.22`), barely detectable right next to the enemy during evil hour (`0.1 >= 0.09` within `~1.4m`).
- **Walking (`loudness = 0.4`)**: Audible within `~6.3m` normally, `~17.3m` during evil hour.
- **Running (`loudness = 1.0`)**: Audible within `~10.9m` normally, `~20.4m` during evil hour.
- **Loud Events (`1.25–1.4`, sparks/planks/wrong valves)**: Audible at extreme range and also trigger `tensionBoost` directly in `EnemyBrain`.

## Line-of-Sight Backends

1. **Custom Callback** (`lineOfSightCheck`) — Used in isolated unit tests.
2. **Rapier3D Physics Raycast** (`physics.castRay`) — Stops `0.55m` short of the player center to prevent self-occlusion and filters strictly to fixed colliders.
3. **2D AABB Fallback** (`obstacles`) — Slab-method XZ intersection for headless tests without Rapier, skipping low obstacles below `75%` of the lower eye height.

## Event Integration

- Subscribes to `playerNoise`, `playerHidden`, and `hourChanged` (`hour >= CONFIG.evilHour`).
- `getEnemyPosition` callback prevents stale noise distance checks as the enemy patrols.
