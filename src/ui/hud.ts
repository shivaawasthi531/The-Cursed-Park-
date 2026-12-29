import { on } from '../shared/events';

export function createHud() {
  const el = (id: string) => document.getElementById(id)!;
  const clock = el('clock'), info = el('info'), start = el('start');
  clock.textContent = '12:00 a.m.';
  start.innerHTML = '<h1>The Cursed Park</h1><p>Click to start. WASD move, Shift run, C crouch, E use, J diary, P pause.</p>';
  const bag = document.createElement('div');
  bag.style.cssText = 'position:fixed;top:14px;right:18px';
  document.body.append(bag);
  on('hourChanged', ({ hour }) => (clock.textContent = `${hour || 12}:00 a.m.`));
  return {
    prompt(text: string) { if (info.textContent !== text) info.textContent = text; },
    items(list: string[]) { bag.textContent = list.join(', '); },
  };
}