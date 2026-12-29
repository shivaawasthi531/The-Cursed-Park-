import { on } from '../shared/events';
import { CONFIG } from '../shared/config';
import type { Vec3 } from '../shared/types';

export function createGates(inv: { has(i: string): boolean; use(i: string): void }, escaped: () => void) {
  let fitted = false;
  on('itemUsed', ({ item }) => {
    if (item === 'lock') fitted = true;
    if (item === 'masterKey') escaped();
  });
  return (p: Vec3, use: boolean) => {
    if (Math.abs(p.x) > 3 || CONFIG.park - Math.abs(p.z) > 2.5) return '';
    const need = fitted ? 'masterKey' : 'lock';
    if (!inv.has(need)) return fitted ? 'You need the master key' : 'The door lock is missing';
    if (use) inv.use(need);
    return fitted ? 'Press E to unlock the gate' : 'Press E to fit the lock';
  };
}