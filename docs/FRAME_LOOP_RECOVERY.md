# Frame Loop Recovery

`src/core/game.ts` runs the game with Three.js's animation loop. The frame
delta is capped at 50ms before it is passed to gameplay and visual systems.
Major subsystems are invoked through a local `safe(name, task, fallback)`
helper.

If a subsystem throws, `safe` records its name and error, logs the exception,
marks that subsystem disabled, and returns the supplied fallback. Later frames
skip that failing subsystem. This isolates a rendering or gameplay failure from
the rest of the frame, but it does not restart the failed subsystem.

In development, global error and unhandled-rejection listeners also save the
latest exception for the debug display. Renderer stats are reset at frame
start; the statistics overlay is updated at frame end.

When adding a system, give it a stable diagnostic name and a fallback suitable
for its return type. Keep stateful cleanup and user-visible failure behavior
explicit; the wrapper is containment, not a substitute for handling expected
errors.
