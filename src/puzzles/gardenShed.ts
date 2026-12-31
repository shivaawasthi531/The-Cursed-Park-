import * as THREE from 'three';
import { emit } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from '../world/textures';

const SYMBOLS = ['○', '△', '✣', '◇', '☾'];

function symbolTexture(symbol: string, potNumber: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#261e16'; ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#735c3e'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 120, 120);
  ctx.fillStyle = '#c4a874'; ctx.font = 'bold 20px Georgia';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(`#${potNumber}`, 12, 10);
  ctx.fillStyle = '#e8dcc0'; ctx.font = '74px serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(symbol, 64, 72);
  return new THREE.CanvasTexture(canvas);
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createGardenShed(scene: THREE.Scene) {
  const clay = pbr(0x35221a, 0x754833, 'stone', 1, 0.98, 2, { seed: 827, weather: 0.86 });
  const goal = shuffle([0, 1, 2, 3, 4]).slice(0, 4);
  const pots = [-34, -33, -32, -31].map((x, index) => {
    const potTextures = SYMBOLS.map(sym => symbolTexture(sym, index + 1));
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.5, 16), clay);
    pot.position.set(x, 0.33, -25.3);
    const startIndex = (goal[index] + 1 + Math.floor(Math.random() * 4)) % SYMBOLS.length;
    const card = new THREE.Sprite(new THREE.SpriteMaterial({ map: potTextures[startIndex] }));
    card.position.set(x, 0.88, -25.3); card.scale.setScalar(0.38);
    scene.add(pot, card);
    return { x, card, textures: potTextures, index: startIndex };
  });

  // Clear instruction board on the back wall visible immediately upon entering the Shed.
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 768; boardCanvas.height = 220;
  const bg = boardCanvas.getContext('2d')!;
  bg.fillStyle = '#1f1a14'; bg.fillRect(0, 0, 768, 220);
  bg.strokeStyle = '#9b8358'; bg.lineWidth = 8; bg.strokeRect(4, 4, 760, 212);
  bg.fillStyle = '#f2e6c8'; bg.font = 'bold 30px Georgia'; bg.textAlign = 'center';
  bg.fillText('MATCH POTS #1 – #4 TO THE CLUE NOTES', 384, 52);
  bg.fillStyle = '#d4c39e'; bg.font = 'bold 21px sans-serif';
  bg.fillText('Note 1/2: On the bench near spawn (#1 & #3)', 384, 102);
  bg.fillText('Note 2/2: On the Mirror House floor (#2 & #4)', 384, 138);
  bg.fillStyle = '#9ec488'; bg.font = 'bold 20px sans-serif';
  bg.fillText('Press E to rotate each pot  ·  A soft click = correct!', 384, 184);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 1.08),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(boardCanvas) }),
  );
  board.position.set(-32.2, 1.98, -28.32);
  scene.add(board);

  // Split clue across two locations: bench near spawn + scrap inside the Mirror House.
  const note1 = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshBasicMaterial({ color: 0xe8ddb8, side: THREE.DoubleSide }));
  note1.position.set(3, 0.82, 10.2); note1.rotation.x = -Math.PI / 2; scene.add(note1);
  const note2 = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.34), new THREE.MeshBasicMaterial({ color: 0xf0e4b8, side: THREE.DoubleSide }));
  note2.position.set(-38.5, 0.12, 33.8); note2.rotation.x = -Math.PI / 2; scene.add(note2);

  const clue1 = `Torn page (1/2): Pot #1 = ${SYMBOLS[goal[0]]}, Pot #3 = ${SYMBOLS[goal[2]]}. Remainder hidden in Mirror House.`;
  const clue2 = `Scrap (2/2): Pots #2 & #4 use ${SYMBOLS[goal[1]]} and ${SYMBOLS[goal[3]]} — the last pot (#4) is ${SYMBOLS[goal[3]]}.`;
  let clue1Taken = false, clue2Taken = false, solved = false;

  return (p: Vec3, use: boolean) => {
    if (!clue1Taken && Math.hypot(p.x - 3, p.z - 10.2) < 1.2) {
      if (use) { clue1Taken = true; note1.visible = false; emit('clueFound', { id: 'garden-order-1', text: clue1 }); }
      return 'Press E to collect the torn pot order page (1/2)';
    }
    if (!clue2Taken && Math.hypot(p.x + 38.5, p.z - 33.8) < 1.35) {
      if (use) { clue2Taken = true; note2.visible = false; emit('clueFound', { id: 'garden-order-2', text: clue2 }); }
      return 'Press E to collect the torn pot scrap (2/2)';
    }
    if (solved) return '';
    const pot = pots.find(q => Math.hypot(q.x - p.x, -25.3 - p.z) < 1.05);
    if (!pot) return '';
    if (use) {
      pot.index = (pot.index + 1) % SYMBOLS.length;
      pot.card.material.map = pot.textures[pot.index];
      if (pot.index === goal[pots.indexOf(pot)]) {
        if (pots.every((q, index) => q.index === goal[index])) {
          solved = true;
          emit('puzzleSolved', { reward: 'hammer' });
        }
        return `A soft click! Pot #${pots.indexOf(pot) + 1} is set.`;
      }
    }
    return `Press E to turn Pot #${pots.indexOf(pot) + 1} (${SYMBOLS[pot.index]})`;
  };
}
