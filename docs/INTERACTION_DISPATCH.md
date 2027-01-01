# Interaction Dispatch

The frame loop in `src/core/game.ts` gathers interaction prompts from the
world's systems. While gameplay is active and not blocked by a transition,
pause, diary, caught sequence, or ending, it passes the same player position and
Use input to the map, five puzzle/room handlers, rides, gates, diary, dropped
items, and hiding controller.

These handlers are evaluated in a fixed order; the first non-empty prompt is
displayed by the HUD. The prompt order is therefore also a tie-breaker when
interaction ranges overlap. The handlers do not share a central target object,
so each is responsible for checking its own range and whether it can respond
to the current Use action.

Use is consumed once near the start of each frame. If the player is in a
jumpscare lock, interaction handlers are skipped and the prompt is cleared.
When adding an interaction, place it deliberately in the dispatch list and
return an empty string when it is not the active nearby target.
