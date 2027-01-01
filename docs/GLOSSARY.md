# Glossary

| Term | Meaning in this project |
| --- | --- |
| Evil hour | The final escalation beginning at 3:00 a.m. |
| Game hour | An in-game hour advanced by `GameClock`; it is not one real hour. |
| Run progress | Day, lives, solved rewards, inventory, clues, and pages held by the day system. |
| Permanent data | `src/core/save.ts` data stored under the `cursedPark` key. |
| Hidden | Player state set while inside a wardrobe; enemy vision treats this as hidden. |
| Noise event | Typed `playerNoise` event containing a world position and loudness. |
| Reward | A string carried by `puzzleSolved`, used to grant an item or unlock another system. |
| Portal / tunnel link | A navigation shortcut used by enemy pathfinding; tunnel links are enabled at evil hour. |
| POV culler | `src/render/culler.ts`, which hides distant scene objects based on player position. |
| Scatter | Instanced rendering of repeated world meshes, implemented in `src/world/instancing.ts`. |
| GLB template | Cached loaded model used as a source for normalized per-instance clones. |
| CCTV access | Reward that unlocks the surveillance room following the Mirror House puzzle. |
| Master key | Inventory item collected from the CCTV room and used at an exit gate. |
| Secret ending | The alternate ending path selected when all four diary pages have been collected. |

For event names and payload shapes, use `src/shared/events.ts`; for item names,
see `src/player/inventory.ts`.
