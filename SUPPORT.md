# Support

Need help running, playing, or contributing to **The Cursed Park**? Use this guide to find the right channel quickly.

## Support Routing Flowchart

```mermaid
flowchart TD
    Start["Need Help?"] --> Type{"What kind of issue?"}
    Type -- "Security vulnerability" --> Sec["Do NOT open public issue!\nFollow SECURITY.md"]
    Type -- "Code of Conduct violation" --> CoC["Contact maintainers privately\nSee CODE_OF_CONDUCT.md"]
    Type -- "Game bug / crash / physics glitch" --> TS["Check docs/TROUBLESHOOTING.md"]
    TS --> Resolved{"Resolved?"}
    Resolved -- "Yes" --> Done["Back to playing / coding"]
    Resolved -- "No" --> Issue["Open GitHub Issue with:\nbrowser, steps, F3 debug text"]
    Type -- "Feature idea / gameplay feedback" --> Idea["Open GitHub Issue\nwith enhancement label"]
    Type -- "How does X work?" --> Docs["Check docs/INDEX.md"]
```

## Self-Service Documentation

Before filing an issue, check these resources:

- **Getting Started**: [README.md](./README.md)
- **Documentation Hub**: [docs/INDEX.md](./docs/INDEX.md)
- **Common Issues & Fixes**: [docs/TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md)
- **Controls & Input**: [docs/INPUT_SYSTEM.md](./docs/INPUT_SYSTEM.md)
- **Puzzle Walkthrough & Mechanics**: [docs/PUZZLE_FLOWCHART.md](./docs/PUZZLE_FLOWCHART.md)
- **Contributing Guide**: [CONTRIBUTING.md](./CONTRIBUTING.md)

## Supported Environments

| Platform / Browser | Status |
| ------------------ | ------ |
| Chrome / Edge (Desktop, WebGL2) | Fully supported |
| Firefox (Desktop, WebGL2) | Supported |
| Safari (macOS/iOS) | Best-effort (pointer lock / autoplay differences possible) |
| Android WebView (Capacitor) | Storage adapter ready; mobile packaging in progress |

## What to Include When Reporting a Bug

1. **OS & Browser** (including version and GPU if rendering-related)
2. **Branch / Commit** (e.g., `main` @ `f8e4afe`)
3. **Steps to Reproduce** (location in park, puzzle state, in-game hour)
4. **Console Output** (any `[game] Disabled failing subsystem:` or `[map]` errors)
5. **Debug Overlay** (press `F3` in dev mode to capture coordinates, pointer lock state, culler stats, and `last exception`)

## Security & Conduct Reports

- For vulnerabilities, follow [SECURITY.md](./SECURITY.md).
- For harassment or conduct concerns, follow [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
