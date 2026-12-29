import { on, emit } from '../shared/events';

export function createInventory(changed: (items: string[]) => void) {
  const items = new Set<string>();
  on('puzzleSolved', ({ reward }) => {
    if (['hammer', 'lock', 'masterKey'].includes(reward)) { items.add(reward); changed([...items]); }
  });
  return {
    has: (i: string) => items.has(i),
    use(item: string) {
      if (!items.has(item)) return;
      if (item !== 'hammer') items.delete(item);
      changed([...items]);
      emit('itemUsed', { item });
    },
  };
}