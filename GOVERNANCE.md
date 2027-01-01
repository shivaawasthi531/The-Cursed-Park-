# Governance

This document describes how decisions are made, how roles are assigned, and how **The Cursed Park** is maintained.

## Governance Model

**The Cursed Park** uses a lightweight **Maintainer-Led** model suited to a small indie game team.

```mermaid
flowchart TD
    Proposal["Proposal / Issue / PR"] --> Review["Maintainer Review\n(Shiva Awasthi & Samarth Sharma)"]
    Review --> Scope{"Major Architectural\nor Gameplay Change?"}
    Scope -- "No (Bug fix / Docs / Minor tweak)" --> Single["1 Maintainer Approval"]
    Scope -- "Yes (Core loop / Physics / Assets)" --> Both["Joint Maintainer Consensus"]
    Single --> Merge["Merge to main"]
    Both --> Merge
```

## Roles

### Maintainers
Maintainers hold merge access to `main`, manage releases and deployments, curate the roadmap, and enforce `CODE_OF_CONDUCT.md`. Current maintainers:
- **Shiva Awasthi** (`@shivaawasthi531`)
- **Samarth Sharma**

### Contributors
Anyone who submits issues, bug reports, pull requests, 3D/audio assets, playtest feedback, or documentation improvements. Contributors gain trust and broader review responsibilities through sustained quality contributions.

## Decision-Making Process

1. **Routine Changes** (bug fixes, documentation, unit tests, small UI polish):
   - Reviewed by at least one maintainer.
   - Must pass `npm run build` and relevant tests.
2. **Design & Architectural Changes** (changing `CONFIG` balance constants, modifying the `src/shared/events.ts` contract, adding dependencies, replacing `.glb`/`.mp3`/`.mp4` assets):
   - Open an issue describing the motivation, performance impact, and affected modules.
   - Requires consensus among active maintainers before merging to `main`.
3. **Emergency Fixes** (broken build, crash on startup, security issue):
   - Any maintainer may merge a minimal fix to restore `main`, then document the change for review.

## Conflict Resolution

Disagreements on implementation or game design are resolved through:
1. Technical discussion in the PR or issue thread, weighing player experience, FPS budget, and maintainability.
2. Small prototype or benchmark when opinions differ on feel or performance.
3. Final tie-breaking decision by the repository owner (`shivaawasthi531`).

## Updating Governance

Changes to this document require approval from the project maintainers and a pull request targeting `main`.
