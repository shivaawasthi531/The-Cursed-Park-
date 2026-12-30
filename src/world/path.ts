import { CONFIG } from '../shared/config';

// side paths: from the main path (x = 0) to every house door
export const SIDE_PATHS = CONFIG.houses.flatMap(h => {
  const front = h.z + h.d / 2, z = front + 3;
  return [
    { x: h.x / 2, z, w: Math.abs(h.x) + 2.4, d: 2.4 },
    { x: h.x, z: (front + z) / 2, w: 2.4, d: z - front },
  ];
});
export const onPath = (x: number, z: number, margin = 0) =>
  SIDE_PATHS.some(p => Math.abs(x - p.x) < p.w / 2 + margin && Math.abs(z - p.z) < p.d / 2 + margin);