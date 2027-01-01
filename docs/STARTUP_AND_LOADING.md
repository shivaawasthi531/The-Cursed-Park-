# Startup and Loading

The browser entry point is `src/main.ts`. It creates the loading UI, waits for
its intro promise, and then calls `startGame()`. Successful initialization
signals `loading.done()`; rejected startup logs the error and calls
`loading.fail()`.

`src/core/game.ts` initializes Rapier, gives the optional CrazyGames SDK up to
two seconds to initialize, and loads persistent player data. It then creates
the renderer, camera, physics world, park, lighting, sky, and distance culler.
The scene is rendered once before heavy rides, audio, and enemy modules are
dynamically imported.

The loading UI in `src/ui/loading.ts` uses Three.js's default loading manager
alongside a minimum display duration. Its progress display is intentionally
stepped; it reaches completion only after the game is ready, tracked assets
finish loading, and the minimum time has elapsed.

When modifying startup order, preserve the loading promise's success and failure
paths and ensure a missing optional portal SDK does not block the game.
