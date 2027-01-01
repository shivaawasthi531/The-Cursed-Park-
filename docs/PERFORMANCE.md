# Performance Notes

The game uses several deliberate limits to control work per frame:

- The renderer caps device pixel ratio at `1.25` and uses a `58m` camera far
  plane (`src/core/game.ts`).
- The distance culler checks world meshes, instanced cells, and sprites instead
  of rendering the whole park. It updates visibility after player movement and
  periodically rescans for asynchronously loaded models (`src/render/culler.ts`).
- Repeated props are grouped into `InstancedMesh` batches by spatial cell, with
  dense groups split into bounded batches (`src/world/instancing.ts`).
- Shadow maps are enabled but not continuously refreshed; the live scene has a
  capped point-light pool and those lights do not cast shadows
  (`src/core/game.ts`, `src/world/lighting.ts`).
- The CCTV feed renders to a small `320 x 180` target at most every `0.1s`, and
  stops rendering when the player is more than 12m from the room
  (`src/puzzles/cctvRoom.ts`).
- Rides, audio, and enemy modules are dynamically imported after an initial
  scene render (`src/core/game.ts`).

Use the F3 overlay's renderer and culler statistics when diagnosing a frame-rate
regression. Measure changes on representative hardware; avoid raising global
light, shadow, or render-distance budgets without profiling.
