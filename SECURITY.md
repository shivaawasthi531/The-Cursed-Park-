# Security Policy

## Supported Versions

**The Cursed Park** is currently in active pre-1.0 development (`v0.1.0`). Security fixes are applied only to the latest commit on the `main` branch.

| Version / Branch | Supported |
| ---------------- | --------- |
| `main` (latest)  | Yes       |
| Feature branches (`Phase-4`, `detailing-phase`, etc.) | No |
| Older commits / archived HTML scenes | No |

## Threat Model Overview

Although **The Cursed Park** is a client-side 3D browser game built with Vite, TypeScript, Three.js, Rapier3D (`@dimforge/rapier3d-compat`), and Howler.js, security still matters across these surfaces:

```mermaid
flowchart LR
    subgraph Client["Browser / Capacitor WebView"]
        DOM["DOM & UI Overlays\n(diary, hud, menu, subtitles)"]
        Storage["Client Storage\n(localStorage / sessionStorage /\nCapacitor Preferences)"]
        WebGL["WebGL / Three.js\n& GLSL Shaders"]
        WASM["Rapier3D WASM\nPhysics Engine"]
        Audio["Howler.js &\nWeb Audio API"]
    end

    Assets["Static Assets\n(.glb, .mp3, .mp4)"] --> WebGL
    Assets --> Audio
    SDK["Optional Third-Party SDK\n(CrazyGames SDK)"] --> DOM
    Config["Build & Deploy\n(Vite / Wrangler)"] --> Client
```

### Key Attack Surfaces

1. **DOM Injection / XSS**: Dynamic HTML rendering such as diary clue text in `src/ui/diary.ts` (`panel.innerHTML`) should never render untrusted external input. Currently all clues originate from static/local code.
2. **Client-Side Storage Tampering**:
   - `cursedPark` (persistent progress in `src/core/save.ts` via `src/platform/android.ts`)
   - `cursedPark.tempProgress.v1` (run progress in `src/core/daySystem.ts` via `sessionStorage`)
   - `cursedPark.audioSettings.v1` (audio settings in `src/audio/sound.ts` via `localStorage`)
   All storage reads wrap `JSON.parse` inside `try/catch` blocks to guard against malformed payloads.
3. **Malformed 3D/Media Assets**: `.glb` models loaded via `GLTFLoader` (`src/world/models.ts`, `src/enemy/brain.ts`, `src/ui/jumpscare.ts`) must come only from trusted project sources inside `public/models/`.
4. **Third-Party SDKs**: `src/platform/crazy.ts` guards calls to `window.CrazyGames?.SDK` and enforces a 2-second init timeout in `src/core/game.ts`.
5. **Supply Chain Dependencies**: NPM packages (`three`, `@dimforge/rapier3d-compat`, `howler`, `vite`, `typescript`, `tsx`, `happy-dom`) should be kept updated and audited.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, follow this disclosure workflow:

```mermaid
flowchart TD
    A["Discover Potential Vulnerability"] --> B["Do Not Disclose Publicly"]
    B --> C["Report Privately to Maintainers\n(GitHub Security Advisory / Private Email)"]
    C --> D["Maintainer Acknowledges Within 72 Hours"]
    D --> E["Reproduce & Assess Severity"]
    E --> F{"Valid Vulnerability?"}
    F -- "No" --> G["Explain Findings & Close"]
    F -- "Yes" --> H["Develop & Test Fix on Private Branch"]
    H --> I["Merge Fix into main"]
    I --> J["Publish Advisory & Credit Reporter"]
```

### What to Include in a Report

- Affected file path(s) or module(s) (e.g., `src/ui/diary.ts`, `src/core/save.ts`, `wrangler.jsonc`)
- Steps to reproduce or proof-of-concept
- Potential impact (XSS, supply-chain compromise, DoS/crash, storage corruption)
- Suggested remediation if known

### Response Targets

| Stage | Target SLA |
| ----- | ---------- |
| Initial acknowledgement | Within 72 hours |
| Triage & severity assessment | Within 7 days |
| Fix for critical/high issues | As soon as practical on `main` |

## Security Best Practices for Contributors

- Never commit API keys, secrets, tokens, or signing keystores (check `.gitignore`).
- Prefer `textContent` over `innerHTML` whenever inserting dynamic strings into DOM elements.
- Validate parsed JSON loaded from `localStorage`, `sessionStorage`, or Capacitor `Preferences`.
- Do not introduce dynamic code execution (`eval`, `new Function`, untrusted `<script>` injection).
- Verify license and provenance before adding `.glb`, `.mp3`, `.mp4`, or texture files.
- Run `npm audit` periodically when updating `package.json` / `package-lock.json`.

## Out of Scope

Because this is a single-player browser horror game with no backend authentication or multiplayer server:

- Client-side speed hacks, dev keys (`F1`–`F9`, `KeyK`, `KeyT`, `KeyU` — gated behind `import.meta.env.DEV`), or local save editing are not considered security vulnerabilities.
- Reports against unmaintained forks or external hosting services are out of scope.
