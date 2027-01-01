# Player Camera and Viewmodel

`src/player/controller.ts` owns the camera orientation and the held-item
viewmodels. The camera uses `YXZ` rotation order: horizontal input updates yaw,
vertical input updates pitch, and pitch is clamped to avoid flipping. The
camera's world position follows the player's physics body and interpolated eye
height, with a small movement bob.

Held models are attached to the camera, so they remain in first-person space.
The torch, hammer, key, and note have separate cached viewmodels; selecting an
item switches visibility and applies a short raise/lower animation. A close
forward ray nudges the held object back when it would intersect nearby geometry.

Wardrobe entry sets a restricted outward-facing yaw and peek height; looking is
clamped while hidden. Riding the Ferris wheel is another camera override,
applied by the game orchestrator after the normal player update.

If changing camera position ownership, account for the normal player update,
wardrobe mode, and ride override rather than applying a competing transform
inside a UI or render helper.
