# Player Controller

`src/player/controller.ts` implements the first-person `Player` class powered by Rapier3D's `KinematicCharacterController`, managing movement, crouching, stamina/exhaustion, flashlight flicker/blackout, head-bob, viewmodel sway, and wardrobe hiding views.

## Update Pipeline Flowchart

```mermaid
flowchart TD
    In["player.update(dt)"] --> Torch["Handle KeyF toggle\nUpdate flicker & powerBlackout timers\nUpdate SpotLight intensity & RGB tint"]
    Torch --> Look["Apply mouse lookX/lookY\n(sensitivity 0.0022, pitch clamp ±1.4 rad)"]
    Look --> Hidden{"state.hidden &&\nhideBaseYaw != null?"}

    Hidden -- "Yes" --> Peek["Clamp yaw ±0.75 rad, pitch ±0.42 rad\nLock eye at 1.52m (louver slats)\nHide held viewmodel & return"]
    Hidden -- "No" --> MoveDir["Read moveX/moveZ, normalize if len > 1"]

    MoveDir --> Posture["Crouch if KeyC or !canStand()\nRun if Shift + moving + !exhausted + stamina > 0"]
    Posture --> Stamina["Drain stamina (10s full sprint)\nOR refill (3.5s full rest; recover at >= 20%)"]
    Stamina --> Physics["Fixed 1/60s step loop (max 4 steps)\nApply gravity (-9.81) & KCC slide/autostep\nEmit playerNoise (0.62) on hard landing"]
    Physics --> Steps["Accumulate travelled distance\nEmit playerStep & playerNoise\n(crouch 0.1 / walk 0.4 / run 1.0)"]
    Steps --> Camera["Set camera position + bob\n& rotation (YXZ order)"]
    Camera --> VM["Animate held viewmodel (bob, sway, swing, switch)\nRaycast 0.8m forward for wall-push offset"]
```

## Movement & Physics Parameters

| Parameter | Value | Source |
| --------- | ----- | ------ |
| Capsule half-height / radius | `0.5` / `0.35` m | `controller.ts` |
| Standing body Y / eye height | `0.87` m / `1.65` m | `controller.ts`, `CONFIG.eyeStand` |
| Crouching body Y / eye height | `0.52` m / `0.95` m | `controller.ts`, `CONFIG.eyeCrouch` |
| Wardrobe slat-peek eye height | `1.52` m | `controller.ts` |
| Walk / Run / Crouch speed | `2.8` / `5.4` / `1.3` m/s | `CONFIG` |
| Stride length (crouch / walk / run) | `0.62` / `1.3` / `1.85` m | `CONFIG.stepLen` |
| Noise loudness (crouch / walk / run) | `0.1` / `0.4` / `1.0` | `controller.ts` |
| Autostep max height / min width | `0.35` m / `0.2` m | `KCC.enableAutostep` |
| Max slope climb / slide angle | `48°` / `58°` | `KCC` |
| Snap to ground distance | `0.22` m | `KCC.enableSnapToGround` |
| Sprint drain duration (100% → 0%) | `10` s | `controller.ts` |
| Stamina refill duration (0% → 100%) | `3.5` s | `controller.ts` |
| Exhaustion clear threshold | `0.20` (20%) | `controller.ts` |

## Flashlight System

- `THREE.SpotLight(0xf3ebd8, 72, 36, 0.46, 0.55, 1.3)` attached to the camera (`castShadow = false`).
- **Auto-oriented GLB**: `flashlight.glb` is rotated horizontally along `-Z` regardless of source axis orientation.
- **Encounter Flicker**: When `encounterDanger > 0.24`, random flickers drop intensity to `18%–60%` for `45–145ms` and shift light color slightly cooler/blue.
- **Blackout Event**: Listening to `powerBlackout` forces the torch off for `duration` seconds (triggered by 2 consecutive Control Room sparks).
- **Hiding Dim**: While inside a wardrobe (`s.hidden`), torch intensity dims to `55%` so faint light bleeds through slats without blinding the view.

## Held Viewmodels & Wall Push

`heldModels` caches viewmodels per `HeldItem` (`torch`, `hammer`, `masterKey`, `note`). Each frame a `0.8m` Rapier raycast checks for nearby walls; if hit closer than `0.8m`, the viewmodel shifts backward by up to `0.2m` so items do not clip into geometry.

## Key Methods

- `teleport({ x, z })` — Repositions player body and zeroes vertical velocity.
- `enterWardrobe(insideX, insideZ, facingYaw)` — Shifts player inside enclosure and points camera **outward** (`facingYaw + Math.PI`) through louver slats.
- `exitWardrobe(outsideX, outsideZ)` — Restores player outside and clears yaw clamp.
- `resetForNextDay(position)` — Resets posture, stamina, danger, blackout, and camera for Day 2 / Day 3.
- `setHeldItem(item)` / `useHeldItem()` — Switches active viewmodel and triggers hammer swing animation (`0.28s`).
