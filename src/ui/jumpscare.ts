import * as THREE from 'three';
import { on } from '../shared/events';

const FREEZE = 3; // seconds
const nextGap = () => 30 + Math.random() * 5;

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d')!;
  g.filter = 'blur(6px)';
  g.fillStyle = '#000';
  g.beginPath(); // long hair and dress
  g.moveTo(128, 30);
  g.bezierCurveTo(60, 40, 75, 170, 55, 250);
  g.lineTo(90, 230); g.lineTo(30, 500); g.lineTo(100, 470); g.lineTo(128, 505);
  g.lineTo(165, 470); g.lineTo(226, 500); g.lineTo(166, 230); g.lineTo(201, 250);
  g.bezierCurveTo(181, 170, 196, 40, 128, 30);
  g.fill();
  g.filter = 'blur(2px)';
  g.fillStyle = '#cfd6e8';
  for (const x of [108, 148]) { g.beginPath(); g.ellipse(x, 100, 7, 4, 0, 0, 7); g.fill(); }
  return new THREE.CanvasTexture(c);
}

export function createJumpscare(scene: THREE.Scene, camera: THREE.Camera, canvas: HTMLElement) {
  const ghost = new THREE.Sprite(new THREE.SpriteMaterial({
    map: shadowTexture(), depthTest: false, depthWrite: false, fog: false,
  }));
  ghost.scale.set(1.4, 2.8, 1);
  ghost.renderOrder = 999;
  ghost.visible = false;
  scene.add(ghost);

  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;background:radial-gradient(circle,#0003 0%,#000e 55%,#000 100%)';
  canvas.after(veil);

  let wait = nextGap(), age = -1;
  const fwd = new THREE.Vector3();

  function screech() {
    try {
      const a = new AudioContext(), o = a.createOscillator(), v = a.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(900, a.currentTime);
      o.frequency.exponentialRampToValueAtTime(120, a.currentTime + 1.2);
      v.gain.setValueAtTime(0.25, a.currentTime);
      v.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 1.2);
      o.connect(v).connect(a.destination);
      o.onended = () => a.close();
      o.start();
      o.stop(a.currentTime + 1.2);
    } catch {}
  }
  function trigger() {
    if (age >= 0) return;
    age = 0;
    wait = nextGap();
    screech();
  }
  on('puzzleSolved', ({ reward }) => {
    if (['hammer', 'lock', 'masterKey'].includes(reward)) trigger();
  });

  // returns true while the player is stuck
  return (dt: number, hidden: boolean) => {
    if (age < 0) {
      if (!hidden && (wait -= dt) <= 0) trigger();
      return false;
    }
    age += dt;
    camera.getWorldDirection(fwd).setY(0).normalize();
    ghost.visible = age < 1.2;
    ghost.position.copy(camera.position).addScaledVector(fwd, THREE.MathUtils.lerp(9, 0.9, Math.min(age / 1.1, 1)));
    ghost.position.y -= 0.25;
    veil.style.opacity = String(Math.min(age / 0.6, 1, Math.max(0, (FREEZE - age) / 0.8)));
    if (age >= FREEZE) { age = -1; ghost.visible = false; veil.style.opacity = '0'; }
    return age >= 0;
  };
}