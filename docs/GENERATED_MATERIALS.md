# Generated Materials

`src/world/textures.ts` produces procedural PBR maps for the world. The
generator exposes patterns including rough surfaces, brick, wood, stone, bark,
rust, paint, and grass. `pbr()` is the material-facing helper; callers can tune
seed, tile scale, accent, weathering, and anisotropy through `PbrOptions`.

Generation uses seeded noise and creates albedo, normal, and roughness data.
Providing a seed makes a material repeatable; absent an explicit seed, the
dark/light colors determine the material seed. Pattern-specific structures
include mortar and chipped edges for brick, seams and grain for wood, joints
for stone, and corrosion for rust.

Texture generation is CPU-side work. Reuse shared material instances where
appropriate and avoid rebuilding maps in per-frame updates. Surface appearance
and gameplay footstep classification are separate concerns.
