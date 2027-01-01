# Troubleshooting

## Game remains on the loading screen

The loading overlay waits for startup readiness and the Three.js loading
manager. Check the browser console for a startup error; `src/main.ts` logs a
rejected `startGame()` promise and displays the loading failure state.

## GLB appears as a box

`src/world/models.ts` intentionally returns a placeholder immediately. A
failed GLB request leaves that placeholder visible and logs a warning. Verify
the requested URL under `models/`, including the configured Vite base path.

## Mouse does not turn the camera

Pointer lock is requested after starting or clicking the canvas. If lock is
unavailable, the input module can show a click-to-capture hint. Touch devices
use on-screen joysticks instead.

## A puzzle appears locked

Check its prerequisite reward and event chain. For example, the Mirror House
requires the Control Room `power` reward; the CCTV room requires the
`cctvAccess` reward.

## Build or tests fail

Run `npm install` if dependencies are missing, then `npm test` and
`npm run build`. Read the first TypeScript or test failure before changing
unrelated modules.
