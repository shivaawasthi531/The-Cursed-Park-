import * as THREE from 'three';
import { data, save } from '../core/save';
import type { Vec3 } from '../shared/types';

const TEXT = [
  'The children laughed until closing. I oiled every horse myself.',
  'The storm came early. One swing was still moving when I locked the shed.',
  'I went back for her voice. I only found her ribbon.',
  'If someone reads this, open the second way. Let me rest.',
];
const SPOTS = [[-34.3, -27.5], [32, -35], [34, 29], [-36, 30], [10, 2.4], [-42, -4]];

export function createDiary(scene: THREE.Scene) {
  const spots = [...SPOTS].sort(() => Math.random() - 0.5);
  const pages = TEXT.map((_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4),
      new THREE.MeshBasicMaterial({ color: 0xe8ddb8, side: THREE.DoubleSide }));
    m.position.set(spots[i][0], 0.7, spots[i][1]);
    m.visible = !data.pages.includes(i);
    scene.add(m);
    return m;
  });
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:10%;padding:24px;background:#e8ddb8;color:#241a0c;display:none;overflow:auto';
  document.body.append(el);
  return {
    get open() { return el.style.display === 'block'; },
    toggle() {
      el.innerHTML = `<h2>Diary ${data.pages.length}/4</h2>` +
        TEXT.map((t, i) => `<p>${data.pages.includes(i) ? t : '…'}</p>`).join('') + '<p>Press J to close</p>';
      el.style.display = this.open ? 'none' : 'block';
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