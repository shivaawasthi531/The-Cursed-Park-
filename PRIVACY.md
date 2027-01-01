# Privacy Policy

**The Cursed Park** is a client-side 3D horror game. It has **no project-operated backend server**, no user accounts, and no built-in analytics tracker operated by the maintainers.

## Data Flow Diagram

```mermaid
flowchart LR
    Game["The Cursed Park\n(Client Runtime)"] --> Local["Browser localStorage\ncursedPark.audioSettings.v1"]
    Game --> Session["Browser sessionStorage\ncursedPark.tempProgress.v1"]
    Game --> Save["Android Capacitor Preferences\nOR localStorage\ncursedPark"]
    Game -. "Optional (only when hosted\non CrazyGames portal)" .-> CG["CrazyGames SDK\n(init / gameplayStart / stop / ad)"]
```

## What Data Is Stored Locally

All data created by the game stays strictly on the user's device:

| Storage Key | Backend | Purpose | Lifetime |
| ----------- | ------- | ------- | -------- |
| `cursedPark` | Capacitor `Preferences` (Android) or `localStorage` (Web) | Saves collected diary `pages`, `clues`, and `hardMode` flag (`src/core/save.ts`) | Persists until user clears site/app data |
| `cursedPark.tempProgress.v1` | `sessionStorage` | Temporary current-run state (`day`, `lives`, `solvedRewards`, `inventoryItems`, `selectedItem`, `clues`, `pages`) (`src/core/daySystem.ts`) | Cleared on Game Over, Escape, or tab close |
| `cursedPark.audioSettings.v1` | `localStorage` | Master `volume` and `muted` state (`src/audio/sound.ts`) | Persists until user clears site data |

## What We Do NOT Collect

- No names, emails, passwords, or account credentials
- No IP logging or geolocation by the game code
- No microphone, camera, or clipboard access
- No third-party ad tracking unless played directly inside a partner portal (e.g., CrazyGames)

## Third-Party Platforms

When deployed on web portals such as **CrazyGames** (`src/platform/crazy.ts`), the host portal may load its own SDK (`window.CrazyGames?.SDK`) to manage gameplay lifecycle signals (`gameplayStart()`, `gameplayStop()`) and midgame ads (`requestAd('midgame')`). On standalone hosting (such as local dev or Cloudflare static assets via `wrangler.jsonc`), `window.CrazyGames` is absent and the adapter is a safe no-op.

When hosted via Cloudflare Pages/Assets, standard infrastructure request logs may be handled according to Cloudflare's privacy policy.

## Clearing Your Data

- **Desktop Browser**: Clear site storage / localStorage for the game origin in browser settings.
- **Android (Capacitor)**: Clear app storage in Android system settings or uninstall the app.
- **In-Game Run State**: Ending a run (escaping or getting Game Over) automatically removes `cursedPark.tempProgress.v1`.

## Contact

For privacy questions, contact the maintainers listed in [MAINTAINERS.md](./MAINTAINERS.md).
