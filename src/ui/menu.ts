import { crazy } from '../platform/crazy';

export function createMenu() {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;display:none;place-content:center;text-align:center;background:#000d';
  document.body.append(el);
  const state = { paused: false, over: false };
  const show = (title: string, button: string, click: () => void) => {
    el.innerHTML = `<h1>${title}</h1><button style="font:inherit;padding:8px 24px">${button}</button>`;
    el.querySelector('button')!.onclick = click;
    el.style.display = 'grid';
  };
  return {
    state,
    pause() {
      if (state.over || state.paused) return;
      state.paused = true;
      crazy.stop();
      show('Paused', 'Resume', () => {
        state.paused = false;
        el.style.display = 'none';
        crazy.start();
        document.querySelector('canvas')!.click();
      });
    },
    end(title: string) {
      if (state.over) return;
      state.over = true;
      crazy.stop();
      document.exitPointerLock();
      show(title, 'Play again', async () => { await crazy.ad(); location.reload(); });
    },
  };
}