# Model Loading Lifecycle

`src/world/models.ts` centralizes GLB loading. `loadModel()` creates and returns
a root group synchronously with a placeholder mesh, then requests the GLB
asynchronously. Successful loads replace the placeholder with a normalized
clone and invoke the optional callback. Callers can add the returned root to a
scene immediately without waiting for the network.

Raw load promises are cached by resolved URL, while normalized templates are
cached by URL and target height. Each caller gets a clone of the normalized
template, so instance transforms can differ without reloading the same file.
Normalization scales the model, places its base at the origin, centers its
horizontal bounds, and enables mesh shadows.

On request failure the loader logs a warning and leaves the placeholder in
place. Model paths use Vite's `BASE_URL` and the `models/` directory. When
adding a model, verify both the requested name and deployed asset URL; a
successful placeholder return does not mean the GLB itself loaded.
