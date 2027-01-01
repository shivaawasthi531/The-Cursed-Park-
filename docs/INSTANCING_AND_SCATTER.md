# Instancing and Scatter

`src/world/instancing.ts` exports `createScatter(scene)`, which batches
repeated transforms into Three.js `InstancedMesh` objects. Items are assigned to
spatial cells using `CONFIG.instanceCell`; dense cells are recursively split so
each batch stays at or below `CONFIG.instanceMaxPerCell`.

Each entry can be a `Matrix4` or a transform with an optional per-instance
color. The helper also provides `at()` and `atS()` constructors and deterministic
`rng(seed)`/`tint()` helpers for repeatable world placement.

`applyBoxUvScale()` adjusts box geometry UVs when its material has a positive
`userData.tileM` value and a texture map. It requires box geometry groups and
does nothing when those preconditions are absent.

The culler works on instanced meshes as scene objects. Ensure newly created
batches have valid matrices and bounds so their visibility radius is useful.
