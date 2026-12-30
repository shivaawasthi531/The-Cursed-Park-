import * as THREE from 'three';
import { emit } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from '../world/textures';

const SYMBOLS = ['✿', '☘', '☀', '♣'];
function label(text: string, w: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8d0b0'; g.fillRect(0, 0, w, 128);
  g.fillStyle = '#1c2a14'; g.font = '80px serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, 64);
  return new THREE.CanvasTexture(c);
}

export function createGardenShed(scene: THREE.Scene) {
  const weatheredClay = pbr(0x35221a, 0x754833, 'stone', 1, 0.98, 2, { seed: 827, weather: 0.86 });
  const goal = [0, 1, 2].map(() => 1 + Math.floor(Math.random() * 3));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.66),
    new THREE.MeshBasicMaterial({ map: label(goal.map(i => SYMBOLS[i]).join(' '), 384) }));
  sign.position.set(-33, 1.8, -28.33);
  scene.add(sign);
  const textures = SYMBOLS.map(s => label(s, 128));
  const pots = [-34, -33, -32].map(x => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.5, 16), weatheredClay);
    pot.position.set(x, 0.25, -25.3);
    const card = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures[0] }));
    card.position.set(x, 0.8, -25.3);
    card.scale.setScalar(0.4);
    scene.add(pot, card);
    return { x, card, i: 0 };
  });
  let solved = false;
  return (p: Vec3, use: boolean) => {
    const pot = pots.find(q => Math.hypot(q.x - p.x, -25.3 - p.z) < 0.9);
    if (!pot || solved) return '';
    if (use) {
      pot.i = (pot.i + 1) % SYMBOLS.length;
      pot.card.material.map = textures[pot.i];
      if (pots.every((q, k) => q.i === goal[k])) {
        solved = true;
        emit('puzzleSolved', { reward: 'hammer' });
      }
    }
    return 'Press E to change the plant (match the sign)';
  };
}
