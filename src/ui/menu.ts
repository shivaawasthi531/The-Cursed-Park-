import { crazy } from '../platform/crazy';

export function createMenu() {
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;inset:0;z-index:16000;display:none;place-content:center;text-align:center;' +
    'background:rgba(0,0,0,0.92);font-family:Georgia,serif;color:#e6e0d6;padding:24px';
  document.body.append(el);
  const state = { paused: false, over: false };
  const show = (title: string, subtitle: string, button: string, click: () => void) => {
    el.innerHTML = `
      <div style="max-width:440px">
        <h1 style="margin:0 0 10px;font-size:clamp(22px,3vw,30px);font-weight:400;letter-spacing:0.28em;text-indent:0.28em;text-transform:uppercase;color:#ebe5db">${title}</h1>
        ${subtitle ? `<p style="margin:0 0 26px;font-family:'Segoe UI',system-ui,sans-serif;font-size:12px;line-height:1.55;letter-spacing:0.06em;color:#8e887f">${subtitle}</p>` : ''}
        <button type="button" style="font:400 12px Georgia,serif;letter-spacing:0.28em;text-indent:0.28em;text-transform:uppercase;padding:10px 28px;border:1px solid rgba(230,224,214,0.42);background:transparent;color:#ebe5db;cursor:pointer">${button}</button>
      </div>`;
    const btn = el.querySelector('button')!;
    btn.onmouseenter = () => { btn.style.borderColor = '#ebe5db'; btn.style.background = 'rgba(255,255,255,0.06)'; };
    btn.onmouseleave = () => { btn.style.borderColor = 'rgba(230,224,214,0.42)'; btn.style.background = 'transparent'; };
    btn.onclick = click;
    el.style.display = 'grid';
  };
  return {
    state,
    pause(onResume?: () => void) {
      if (state.over || state.paused) return;
      state.paused = true;
      crazy.stop();
      show('Paused', '', 'Resume', () => {
        state.paused = false;
        el.style.display = 'none';
        crazy.start();
        onResume?.();
      });
    },
    end(title: string, subtitle = '', onPlayAgain?: () => void) {
      if (state.over) return;
      state.over = true;
      crazy.stop();
      document.exitPointerLock();
      show(title, subtitle, 'Play Again', async () => {
        onPlayAgain?.();
        await crazy.ad();
        location.reload();
      });
    },
  };
}
