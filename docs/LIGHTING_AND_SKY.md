# Lighting and Sky

`src/world/sky.ts` creates the night background, exponential fog, moon, halo,
stars, directional moonlight, hemisphere light, mist sprites, and drifting
dust. The sky group follows the camera so the celestial backdrop remains
centered; fog density and color can shift with encounter danger.

`src/world/lighting.ts` adds cool ambient fill and a capped set of warm point
lights. Lamps support `steady`, `gentle`, and `failing` flicker modes. Park
lamps stay off until the Control Room restores power. Evil hour changes ambient
color and accelerates flicker; danger introduces colder color grading.

The live renderer bakes shadow maps rather than updating them every frame.
Point lights do not cast shadows. When adding lights, preserve the configured
budget and use the existing event hooks for hour, power, and danger transitions.
See [RENDERING_PIPELINE.md](./RENDERING_PIPELINE.md) for post-processing.
