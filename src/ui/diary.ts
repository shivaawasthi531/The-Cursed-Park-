import * as THREE from 'three';
import { data, save } from '../core/save';
import { on } from '../shared/events';
import type { Vec3 } from '../shared/types';

const TEXT = [
  'The children laughed until closing. I oiled every horse myself.',
  'The storm came early. One swing was still moving when I locked the shed.',
  'I went back for her voice. I only found her ribbon.',
  'If someone reads this, open the second way. Let me rest.',
];
const SPOTS = [[-34.3, -27.5], [32, -35], [34, 29], [-36, 30], [10, 2.4], [-42, -4]];

export function createDiary(scene: THREE.Scene) {
  data.clues ??= {};
  on('clueFound', ({ id, text }) => {
    if (data.clues[id] === text) return;
    data.clues[id] = text;
    save();
  });
  const spots = [...SPOTS].sort(() => Math.random() - 0.5);
  const pages = TEXT.map((_, i) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, 0.4),
      new THREE.MeshBasicMaterial({ color: 0xe8ddb8, side: THREE.DoubleSide }),
    );
    m.position.set(spots[i][0], 0.7, spots[i][1]);
    m.visible = !data.pages.includes(i);
    scene.add(m);
    return m;
  });

  const backdrop = document.createElement('div');
  backdrop.style.cssText =
    'position:fixed;inset:0;z-index:100;background:rgba(6,5,4,0.72);display:none;' +
    'align-items:center;justify-content:center;padding:24px;pointer-events:auto';

  const panel = document.createElement('div');
  panel.style.cssText =
    'width:min(760px,92vw);max-height:80vh;overflow:auto;padding:22px 26px;' +
    'background:#1a1612;color:#e6dac0;border:2px solid #8a7046;border-radius:10px;' +
    'box-shadow:0 16px 48px rgba(0,0,0,0.85);font:14px/1.55 Georgia,serif';

  backdrop.append(panel);
  document.body.append(backdrop);

  const close = () => {
    backdrop.style.display = 'none';
  };
  backdrop.addEventListener('click', event => {
    if (event.target === backdrop) close();
  });

  const render = () => {
    const clues = Object.values(data.clues);
    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #594a33;padding-bottom:10px;margin-bottom:14px">
        <h2 style="margin:0;color:#e8c66a;letter-spacing:0.06em;font-size:20px">DIARY & CLUE INVENTORY (${data.pages.length}/4)</h2>
        <button id="diary-close" type="button" style="padding:6px 12px;border:1px solid #8a7046;border-radius:6px;background:#2f261b;color:#f0e4c8;cursor:pointer;font:12px Georgia,serif">✕ Close [J / Esc]</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-bottom:18px">
        ${TEXT.map((t, i) => `
          <div style="padding:10px 12px;border:1px solid ${data.pages.includes(i) ? '#7a623c' : '#3a3228'};border-radius:6px;background:${data.pages.includes(i) ? '#262018' : '#14110e'};color:${data.pages.includes(i) ? '#ebe0c6' : '#736958'}">
            <div style="font-size:11px;letter-spacing:0.08em;color:#bfa15f;margin-bottom:4px">PAGE ${i + 1}</div>
            <div>${data.pages.includes(i) ? t : 'Not found yet…'}</div>
          </div>`).join('')}
      </div>
      <div style="border-top:1px solid #594a33;padding-top:12px">
        <h3 style="margin:0 0 8px;color:#e8c66a;font-size:15px;letter-spacing:0.05em">FOUND CLUES (${clues.length})</h3>
        ${clues.length
          ? `<div style="display:flex;flex-direction:column;gap:8px">${clues.map(t => `<div style="padding:8px 12px;border-left:3px solid #c9a452;background:#241e16;border-radius:4px">${t}</div>`).join('')}</div>`
          : '<div style="color:#736958">No clue pages collected yet.</div>'}
      </div>
    `;
    panel.querySelector('#diary-close')?.addEventListener('click', close);
  };

  return {
    get open() { return backdrop.style.display === 'flex'; },
    close,
    toggle() {
      if (backdrop.style.display === 'flex') {
        close();
      } else {
        render();
        backdrop.style.display = 'flex';
      }
    },
    update(dt: number, p: Vec3, use: boolean) {
      let text = '';
      pages.forEach((m, i) => {
        if (!m.visible) return;
        m.rotation.y += dt;
        if (Math.hypot(m.position.x - p.x, m.position.z - p.z) > 1.3) return;
        text = 'Press E to take the diary page';
        if (use) { m.visible = false; data.pages.push(i); save(); }
      });
      return text;
    },
  };
}
