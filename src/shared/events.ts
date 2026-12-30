import type { Vec3 } from './types';
export interface Events {
  playerNoise: { position: Vec3; loudness: number };
  playerStep: { position: Vec3; mode: 'crouch' | 'walk' | 'run' };
  playerHidden: { hidden: boolean };
  playerCaught: {};
  hourChanged: { hour: number };
  timeUp: {};
  puzzleSolved: { reward: string };
  itemUsed: { item: string };
  waterSplash: { position: Vec3; source: 'player' | 'entity' };
}
const map = new Map<keyof Events, ((d: any) => void)[]>();
export const on = <K extends keyof Events>(k: K, f: (d: Events[K]) => void) => {
  map.set(k, [...(map.get(k) ?? []), f]);
};
export const emit = <K extends keyof Events>(k: K, d: Events[K]) => map.get(k)?.forEach(f => f(d));
