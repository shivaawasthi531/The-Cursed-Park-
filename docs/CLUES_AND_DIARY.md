# Clues and Diary

Clues are emitted as `clueFound` events with an ID and display text. Systems
that produce clues include the Garden Shed, Pump House, CCTV room, and exit
gates. The inventory listens for clue events and makes the note item available;
the game orchestrator records the clue in run progress.

Diary page numbers are stored separately from clue text in `src/core/save.ts`.
The diary UI is managed by `src/ui/diary.ts`, and the game checks whether four
pages have been collected when selecting the ending. Collecting all four
enables the alternate ending path and sets the hard-mode profile flag.

Clue IDs should remain stable because run-progress records clues by ID. When
adding a clue, use the existing event payload and decide whether it belongs to
temporary run progress or long-lived profile data; see
[SAVE_AND_PERSISTENCE.md](./SAVE_AND_PERSISTENCE.md).
