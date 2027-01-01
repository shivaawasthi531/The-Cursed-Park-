export const CONFIG = {
  walk: 2.8, run: 5.4, crouch: 1.3,
  eyeStand: 1.65, eyeCrouch: 0.95,
  park: 70,   // half size in metres
  instanceCell: 20,
  instanceMaxPerCell: 350,
  fog: 0.048,
  /** Minimal POV render distance (meters) so the whole park never renders at once. */
  renderDistance: 40,
  spawn: { x: 0, z: 9 },
  houses: [
    { x: -32, z: -26, w: 6, d: 5 },
    { x: 34, z: -34, w: 8, d: 6 },
    { x: 32, z: 30, w: 7, d: 6 },
    { x: -36, z: 32, w: 10, d: 8 },
    { x: -14, z: -48, w: 8, d: 6 },
  ],
  stepLen: { crouch: 0.62, walk: 1.3, run: 1.85 },
  batEvery: 6,
  // Night clock (M2): 12:00 a.m. -> 4:00 a.m., 1 game hour = 3 real minutes
  hourSeconds: 180,
  evilHour: 3,
  endHour: 4,
};

export const RIDE_POSITIONS = {
  carousel: { x: -16, y: 0, z: -12, radius: 7.5 },
  ferris: { x: 18, y: 0, z: -12, revealRadius: 65 },
  trainWest: { x: -26, y: 0, z: 4 },
  trainEast: { x: 26, y: 0, z: 4 },
  swings: { x: 14, y: 0, z: 16, triggerRadius: 6.5 },
} as const;
