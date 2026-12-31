import { on, emit } from '../shared/events';

export const ITEM_SLOTS = ['torch', 'hammer', 'lock', 'masterKey', 'note'] as const;
export type HeldItem = typeof ITEM_SLOTS[number];

export interface InventoryApi {
  has(item: string): boolean;
  isEquipped(item: string): boolean;
  selected(): HeldItem;
  select(item: string): void;
  equip(item: string): void;
  held(): HeldItem;
  cycle(direction?: number): void;
  use(item: string, target?: string): boolean;
  drop(): HeldItem | null;
  pickup(item: HeldItem): void;
}

export function createInventory(changed: (items: string[], selected: HeldItem) => void): InventoryApi {
  const items = new Set<string>(['torch']);
  let held: HeldItem = 'torch';
  const notify = () => changed(ITEM_SLOTS.filter(item => items.has(item)), held);
  const acquire = (item: string, autoEquip = true) => {
    if (!ITEM_SLOTS.includes(item as HeldItem)) return;
    const wasOwned = items.has(item);
    items.add(item);
    if (autoEquip && !wasOwned && item !== 'torch') held = item as HeldItem;
    notify();
  };
  on('puzzleSolved', ({ reward }) => acquire(reward, true));
  on('clueFound', () => acquire('note', false));

  const select = (item: string) => {
    if (!items.has(item) || !ITEM_SLOTS.includes(item as HeldItem)) return;
    held = item as HeldItem;
    notify();
  };
  const cycle = (direction = 1) => {
    const available = ITEM_SLOTS.filter(item => items.has(item));
    if (available.length < 2) return;
    const index = available.indexOf(held);
    select(available[(index + direction + available.length) % available.length]);
  };
  window.addEventListener('keydown', event => {
    const slot = Number(event.code.replace('Digit', '')) - 1;
    if (slot >= 0 && slot < ITEM_SLOTS.length && event.code.startsWith('Digit')) select(ITEM_SLOTS[slot]);
    if (event.code === 'KeyQ' && !event.repeat) cycle();
  });
  window.addEventListener('wheel', event => cycle(event.deltaY >= 0 ? 1 : -1), { passive: true });

  notify();
  return {
    has: item => items.has(item),
    isEquipped: item => held === item,
    selected: () => held,
    select,
    equip: select,
    held: () => held,
    cycle,
    use(item, target) {
      if (!items.has(item) || held !== item) return false;
      if (item === 'lock' || item === 'masterKey') items.delete(item);
      emit('itemUsed', { item, target });
      notify();
      return true;
    },
    drop() {
      if (held === 'torch' || !items.has(held)) return null;
      const dropped = held;
      items.delete(dropped);
      const remaining = ITEM_SLOTS.filter(item => items.has(item));
      held = remaining[0] ?? 'torch';
      notify();
      return dropped;
    },
    pickup(item) {
      acquire(item);
    },
  };
}
