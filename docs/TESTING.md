# Testing

The test suite uses Node's built-in test runner through `tsx` and `happy-dom`.
Tests under `tests/` exercise input, movement, map/house collision setup,
event chains, the frame loop, day progression, and enemy navigation.

Run all configured tests with:

```sh
npm test
```

The package script explicitly runs `input`, `move`, `map`, `chain`, `loop`, and
`house` tests. The repository also contains `daySystem.test.mts` and
`enemyNav.test.mts`; run those directly with `npx tsx
tests/daySystem.test.mts` and `npx tsx tests/enemyNav.test.mts` when working on
those modules.

Tests that need browser globals import `tests/environment.mts`. Prefer pure
module APIs and injected callbacks/options for isolated tests; use shared event
subscriptions only when the behavior under test depends on event wiring.
`npm run build` is the project type-check plus production bundle validation.
