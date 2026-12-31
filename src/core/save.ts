import { storage } from '../platform/android';
export const data = { pages: [] as number[], clues: {} as Record<string, string>, hardMode: false };
export async function load() {
  try { Object.assign(data, JSON.parse((await storage.get('cursedPark')) ?? '{}')); } catch {}
}
export const save = () => storage.set('cursedPark', JSON.stringify(data));
