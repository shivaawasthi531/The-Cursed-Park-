export const CONFIG = {
  walk: 2.8, run: 5.4, crouch: 1.3,
  eyeStand: 1.65, eyeCrouch: 0.95,
  park: 70,   // half size in metres
  instanceCell: 20,
  instanceMaxPerCell: 350,
  fog: 0.064, // distant silhouettes stay visible behind the local ground mist
  spawn: { x: 3, z: 9 },
  houses: [
    { x: -32, z: -26, w: 6, d: 5 },
    { x: 34, z: -34, w: 8, d: 6 },
    { x: 32, z: 30, w: 7, d: 6 },
    { x: -36, z: 32, w: 10, d: 8 },
  ],
  stepLen: { crouch: 0.62, walk: 1.3, run: 1.85 },
  batEvery: 6,
  // Night clock (M2): 12:00 a.m. -> 4:00 a.m., 1 game hour = 3 real minutes
  hourSeconds: 180,
  evilHour: 3,
  endHour: 4,
};
