# Save and Persistence

The project has two separate persistence lifetimes.

## Long-lived player data

`src/core/save.ts` exports a shared `data` object containing collected diary
page numbers, clue text keyed by clue ID, and the `hardMode` flag. `load()`
reads and merges the JSON value stored under `cursedPark`; `save()` serializes
the current object through `src/platform/android.ts`. That adapter selects
Capacitor Preferences on Android when available, otherwise browser
`localStorage`.

## Temporary run progress

`src/core/daySystem.ts` stores a run snapshot in `sessionStorage` under
`cursedPark.tempProgress.v1`. The snapshot contains the day, remaining lives,
solved rewards, inventory and selection, clues, pages, and update timestamp.
It is scoped to the current browser session and cleared when a run ends.

Do not treat run progress and the `cursedPark` profile as interchangeable:
they have different keys, schemas, and clearing rules. See
[MULTIDAY_RUNS.md](./MULTIDAY_RUNS.md) for retry behavior.
