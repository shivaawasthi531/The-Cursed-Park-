# Platform Adapters

Platform integration is isolated under `src/platform/`.

## Android storage

`src/platform/android.ts` exports `storage.get` and `storage.set`. When the
Capacitor Preferences plugin is available, values are read and written through
that plugin; otherwise the adapter uses browser `localStorage`. The adapter is
used by `src/core/save.ts` for persistent game data.

## CrazyGames

`src/platform/crazy.ts` wraps the optional `window.CrazyGames.SDK`. It exposes
initialization, gameplay start/stop notifications, and a midgame-ad request.
The game's startup waits for SDK initialization or a two-second timeout. SDK
availability is optional for local browser play.

## Poki

`src/platform/poki.ts` is currently an empty module; it does not provide an
active SDK adapter.

When adding another host integration, keep platform-specific APIs behind this
directory and avoid requiring the SDK for the core game loop.
