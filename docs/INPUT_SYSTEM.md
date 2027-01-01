# Input System

`src/core/input.ts` abstracts desktop keyboard/mouse pointer-lock controls and mobile dual-joystick touch controls into a single polling API consumed by `Player` and `game.ts`.

## Input Routing Flowchart

```mermaid
flowchart TD
    Device{"matchMedia('(pointer: coarse)')?"}
    Device -- "Desktop (false)" --> KB["window keydown/keyup (capture: true)\nWASD / Arrows / Shift / C / E / F / G"]
    Device -- "Desktop (false)" --> Mouse["Pointer Lock on canvas click\nmousemove -> lookX/lookY\nRight-click -> used"]
    Device -- "Touch (true)" --> TouchUI["createTouchUi(canvas)\nLeft Stick: move (stick.x/z)\nRight Stick: camera turn\nButtons: USE, RUN, DUCK, MAP, DIARY, ITEM"]

    KB --> State["Input Polling State"]
    Mouse --> State
    TouchUI --> State

    State --> Player["Player.update(dt)\nmoveX, moveZ, run, crouch, takeTorchToggle()"]
    State --> Loop["game.ts Loop\ntakeUse(), takeDrop(), lookX, lookY"]
```

## Desktop Key & Mouse Bindings

| Control | Key / Action | Behavior |
| ------- | ------------ | -------- |
| Move | `W` `A` `S` `D` or Arrow keys | Directional movement (`moveX`, `moveZ`) |
| Look | Mouse (with Pointer Lock) | Accumulates `lookX`, `lookY` deltas |
| Sprint | `ShiftLeft` | `run` getter (active when held) |
| Crouch | `C` (`KeyC`) | `crouch` getter |
| Interact / Use | `E` (`KeyE`) or Right-Click | Edge-triggered via `takeUse()` |
| Flashlight Toggle | `F` (`KeyF`) | Edge-triggered via `takeTorchToggle()` |
| Drop Held Item | `G` (`KeyG`) | Edge-triggered via `takeDrop()` |
| Inventory Slot | `1`–`4` (`Digit1`–`Digit4`) | Handled in `src/player/inventory.ts` |
| Cycle Inventory | `Q` (`KeyQ`) or Mouse Wheel | Handled in `src/player/inventory.ts` |
| Diary & Clues | `J` (`KeyJ`) | Toggles diary overlay in `game.ts` |
| Map | `M` (`KeyM`) | Handled in `src/ui/parkMap.ts` |
| Pause / Close | `P` (`KeyP`) or `Esc` | Closes diary first, else toggles pause menu |

## Pointer Lock Resilience

- On `blur`, `this.keys.clear()` prevents stuck movement keys when switching tabs or alt-tabbing.
- `requestMouseLock()` catches rejected promises safely and sets `lockRequestFailed = true`.
- `requestMouseLockWithRetry()` attempts lock immediately and retries once after `1300ms` (useful after exiting video cutscenes or day transitions).
- `pointerHint()` returns `'Click to capture mouse'` if pointer lock failed on desktop so the HUD can guide the player.

## Mobile Touch Controls

When `matchMedia('(pointer: coarse)').matches` is `true`, clicking Start spawns a full-screen overlay containing:
- **Left Joystick (`stick`)** — Normalized within a `45px` drag radius (`120px` pad).
- **Right Joystick (`turn`)** — Quadratic turn curve (`x * |x| * 1100 * dt` yaw, `z * |z| * 700 * dt` pitch) driven via `requestAnimationFrame`.
- **Action Buttons** — `USE`, `RUN` (hold), `DUCK` (toggle `KeyC`), `MAP` (dispatches `KeyM`), `DIARY` (dispatches `KeyJ`), `ITEM` (dispatches `KeyQ`).

## Edge-Triggered Semantics

`takeUse()`, `takeTorchToggle()`, and `takeDrop()` read and immediately reset their boolean flags so holding a key never triggers repeated interactions on subsequent frames.
