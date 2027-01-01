# Inventory & Items

`src/player/inventory.ts` manages the player's four-slot hotbar, automatic reward pickup from the event bus, manual selection/cycling, consumption, and integration with world-space physics drops in `src/core/game.ts`.

## Item Lifecycle Flowchart

```mermaid
flowchart TD
    Start["Game Start\nDefault item: 'torch' (equipped)"] --> Acquire{"Event received"}
    Acquire -- "puzzleSolved (hammer / masterKey)" --> AddEquip["Add to Set & auto-equip"]
    Acquire -- "clueFound" --> AddNote["Add 'note' (do not auto-equip)"]

    AddEquip --> Select["Player selects via:\nDigit1-4 · KeyQ · MouseWheel"]
    AddNote --> Select

    Select --> Action{"Player action"}
    Action -- "use(item, target)" --> CheckMaster{"item == 'masterKey'?"}
    CheckMaster -- "Yes" --> Consume["Delete from Set\nemit('itemUsed')"]
    CheckMaster -- "No" --> EmitUse["Keep in Set\nemit('itemUsed')"]

    Action -- "Press G -> drop()" --> IsTorch{"held == 'torch'?"}
    IsTorch -- "Yes" --> Refuse["Return null\n(torch cannot be dropped)"]
    IsTorch -- "No" --> SpawnRB["Remove from Set\nSpawn dynamic Rapier box + impulse"]
    SpawnRB --> Pickup["Walk within 1.5m & Press E\ninv.pickup(item) & remove body"]
    Pickup --> Select
```

## Slot Definitions (`ITEM_SLOTS`)

| Slot # | ID | Source | Auto-Equip | Droppable | Consumed on Use |
| ------ | -- | ------ | ---------- | --------- | --------------- |
| 1 | `torch` | Always owned at start | Default | No | No |
| 2 | `hammer` | Garden Shed (`puzzleSolved: 'hammer'`) | Yes | Yes | No |
| 3 | `masterKey` | CCTV Room (`puzzleSolved: 'masterKey'`) | Yes | Yes | Yes |
| 4 | `note` | Any `clueFound` event | No | Yes | No |

## Input Bindings

- **`1`–`4` (`Digit1`–`Digit4`)** — Select slot directly if owned.
- **`Q` (`KeyQ`)** — Cycle forward through owned items (no-op if fewer than 2 items).
- **Mouse Wheel** — Scroll down cycles forward (`+1`), scroll up cycles backward (`-1`).
- **`G` (`KeyG`)** — Drops the currently held non-torch item forward (`0.85m` ahead, `0.9m` height) with a dynamic Rapier cuboid collider (`0.14 × 0.09 × 0.14`, density `1.1`, friction `0.8`) and toss impulse (`forward * 1.4, y: 0.55`).

## UI & Viewmodel Sync

Every state mutation invokes `changed(orderedItems, selected)`, which in `src/core/game.ts`:
1. Updates the HUD hotbar (`hud.items(...)`).
2. Switches the camera-mounted 3D viewmodel (`player.setHeldItem(selected)`).
3. Persists inventory state to temporary run storage (`daySystem.recordInventory(...)`).
