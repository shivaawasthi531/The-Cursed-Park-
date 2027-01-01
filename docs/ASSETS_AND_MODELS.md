# Assets and Models

## Model loading

`src/world/models.ts` loads GLB files with `GLTFLoader`. Model URLs are built as
`<Vite BASE_URL>/models/<name>.glb`; callers can also pass a name ending in
`.glb`. Keep model files in the deployed `models/` asset directory so that the
same URL convention works in development and production.

`loadModel(name, targetHeight, onLoaded?)` returns a group immediately with a
placeholder mesh. When the request succeeds, the placeholder is replaced by a
normalized clone and the optional callback runs. Missing or failed GLBs are
warned about and leave the placeholder in place.

Raw GLB requests and normalized templates are cached. Normalization scales most
models by their height, centers them horizontally, places their bottom at the
origin, and enables mesh shadows. Locks and the flashlight use their largest
dimension as the reference instead.

## Other assets

The game also imports ending and intro video files from the repository root in
`src/core/game.ts`, and audio files are selected by `src/audio/sound.ts`.
`src/world/textures.ts` generates several PBR maps procedurally rather than
requiring a separate image for each material.
