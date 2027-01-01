# Control Room Puzzle

The Control Room puzzle restores park power by flipping five labeled breakers
in the order shown on its wiring diagram. The order is randomized when the
puzzle is constructed. Each successful flip emits a `playerNoise` event; the
final breaker emits the `power` puzzle reward and restores park lighting.

Without the Pump House's `tunnel` reward, breaker timing matters. The
Mirror Wing breaker has a longer safe interval than the others. Incorrect or
too-quick attempts reset breaker state and make a loud spark. Two consecutive
sparks trigger a five-second `powerBlackout`. Once the pump has been redirected,
the short-circuit timing restriction is removed, though an incorrect sequence
still resets the panel.

`ControlRoomPuzzle` is the pure logic layer and supports injected event
callbacks. `createControlRoom()` adds the diagram, labels, lever animation,
spark particles, and interaction prompts.
