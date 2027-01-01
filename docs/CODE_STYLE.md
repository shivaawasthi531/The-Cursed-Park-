# Code Style

The source is TypeScript using ES modules, strict compiler checking, and
extensionless relative imports in application code. `tsconfig.json` targets
ES2022, uses bundler module resolution, and includes `src/`.

## Local conventions

- Keep gameplay rules in small modules and export pure state machines where
  possible; puzzle logic and clock/day rules are testable without rendering.
- Use `src/shared/types.ts` and `src/shared/events.ts` for shared contracts
  instead of duplicating event payloads.
- Keep world construction in `src/world/`, interface code in `src/ui/`, and
  orchestration in `src/core/game.ts`.
- Name modules for their responsibility and use camelCase for TypeScript
  symbols. Configuration is centralized in `src/shared/config.ts`.
- Add focused tests under `tests/` for deterministic logic and preserve the
  project's `npm test` command when adding test files.

Follow the nearby module's formatting and error-handling style when extending
existing code.
