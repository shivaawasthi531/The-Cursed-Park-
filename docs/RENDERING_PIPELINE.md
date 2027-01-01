# Rendering Pipeline

**The Cursed Park** balances eerie nocturnal atmosphere with steady WebGL frame rates using a tight camera far plane, static shadows, a capped flickering light pool, a POV distance culler, and a single-pass GLSL color grade shader.

## Render Pipeline Flowchart

```mermaid
flowchart LR
    Scene["THREE.Scene\n(Meshes, InstancedMesh, Sprites)"]
    Culler["render/culler.ts\nDistance Culler (maxDistance: 40m\nsprites: 28m, rescan: 90 frames)"]
    Cam["PerspectiveCamera\nFOV 72° · Near 0.1m · Far 58m"]
    RP["RenderPass\n(HalfFloatType RT on WebGL2)"]
    OP["OutputPass\n(ACESFilmicToneMapping, exp 1.2)"]
    GP["ShaderPass (GRADE_SHADER)\nLift/Gamma/Gain · Evil Tint\nDanger Vignette · Aberration · Grain"]
    Screen["Canvas Output\n(pixelRatio <= 1.25)"]

    Scene --> Culler --> Cam --> RP --> OP --> GP --> Screen
```

## Post-Processing Color Grade (`src/render/grade.ts`)

Uses Three.js `EffectComposer` with `RenderPass`, `OutputPass`, and a custom `ShaderPass`. On WebGL2, uses a `THREE.HalfFloatType` render target; if post-processing initialization throws, gracefully degrades to raw `renderer.render(scene, camera)`.

### Uniforms & Visual Effects

| Effect | Constant / Value | Dynamic Trigger |
| ------ | ---------------- | --------------- |
| Lift / Gamma / Gain | `(0.004,0.003,0.009)` / `(1.02,1.015,0.99)` / `(0.99,0.992,1.01)` | Base moonlight look |
| Shadow / Highlight Tint | Cool night blue / warm lamp highlights | Static contrast split |
| Evil-Hour Sickly Tint | `uSicklyTint (0.02, 0.012, -0.025)` | Smoothly damps to `1.0` at `3:00 a.m.` |
| Saturation | Base `0.92` (`-0.17` at max danger) | Drains color as enemy nears |
| Vignette | Base `0.22` (`+0.32` at max danger) | Tightens edge framing (`dangerRange: 15m`) |
| Chromatic Aberration | Base `0.0012` (`+0.0028` at max danger) | Plus subtle radial wavering when close |
| Film Grain & Dither | `0.012` (`+0.006` danger), 24fps stepped | Prevents dark gradient banding |

## POV Distance Culler (`src/render/culler.ts`)

- Tracks scene `Mesh`, `InstancedMesh`, and `Sprite` children.
- Skips objects marked `userData.noCull`, lights, cameras, `Points`, and huge planes/sky domes (`radius > 100m`).
- Recomputes visibility only when player moves `>= 0.75m` (or every `90` frames to pick up lazily loaded `.glb` models).
- Hides sprites more aggressively (`min(28, maxDist * 0.72)` = `28m`).
- Exposes `getStats()` (`{ visible, culled, total }`) displayed in the `F3` debug overlay.

## Lighting & Atmosphere (`src/world/lighting.ts`, `src/world/sky.ts`)

- **Static Shadow Map**: `PCFSoftShadowMap`, `renderer.shadowMap.autoUpdate = false`, baked once (`needsUpdate = true`).
- **PointLight Pool**: Capped at `maxPointLights = 6`, no dynamic shadows:
  - Spawn path `(2.8, 3.2, 9)` — `gentle`
  - Pump House interior `(34, 2.5, -34)` — `failing`
  - Pump House door `(34, 3.1, -29.5)` — `gentle`
  - Garden Shed `(-32, 3.0, -22)` — `steady`
  - Park crossroad `(0, 3.2, 0)` — `gentle`
  - CCTV Room `(-14, 2.6, -48)` — `failing`
- **Flicker Multiplier**: Pure `computeFlickerMultiplier()` supports `'steady'`, `'gentle'`, and `'failing'` modes, speeding up by `1.45×` during evil hour.
- **Sky Dome**: Tracks camera position (`sky(dt, camera.position)`) with moon and stars positioned inside the `58m` far plane (`50m`).
