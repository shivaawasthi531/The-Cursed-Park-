import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { on } from '../shared/events';
import { ITEM_SLOTS, type HeldItem } from '../player/inventory';
import { modelUrl } from '../world/models';

const ITEM_LABELS: Record<HeldItem, string> = {
  torch: 'Torch',
  hammer: 'Hammer',
  masterKey: 'Master Key',
  note: 'Note',
};

function makeFallbackIcon(item: HeldItem): string {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!g) return '';
  g.strokeStyle = '#d9ccb2';
  g.fillStyle = '#d9ccb2';
  g.lineWidth = 3;
  if (item === 'torch') {
    g.fillRect(16, 26, 24, 12);
    g.fillRect(40, 22, 8, 20);
  } else if (item === 'hammer') {
    g.fillRect(30, 22, 6, 30);
    g.fillRect(18, 14, 28, 10);
  } else if (item === 'masterKey') {
    g.strokeStyle = '#e4be5b';
    g.beginPath(); g.arc(22, 32, 8, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e4be5b';
    g.fillRect(30, 30, 20, 4);
    g.fillRect(42, 34, 3, 6);
    g.fillRect(47, 34, 3, 8);
  } else {
    g.fillStyle = '#e8ddb8';
    g.fillRect(18, 14, 28, 36);
    g.fillStyle = '#4a3b28';
    g.fillRect(23, 22, 18, 2);
    g.fillRect(23, 29, 18, 2);
    g.fillRect(23, 36, 12, 2);
  }
  return c.toDataURL();
}

function renderGlbIcons(onReady: (icons: Partial<Record<HeldItem, string>>) => void): void {
  if (typeof document === 'undefined' || typeof WebGLRenderingContext === 'undefined') return;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return;
  }
  renderer.setSize(96, 96);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xfff4e0, 1.35));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 3, 4);
  const rim = new THREE.DirectionalLight(0x9bb8e8, 0.9);
  rim.position.set(-3, -1, -2);
  scene.add(key, rim);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  camera.position.set(0, 0.15, 2.3);
  camera.lookAt(0, 0, 0);

  const snapshot = (obj: THREE.Object3D): string => {
    const holder = new THREE.Group();
    const clone = obj.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    clone.scale.setScalar(1.05 / maxDim);
    clone.updateMatrixWorld(true);
    box.setFromObject(clone);
    const center = box.getCenter(new THREE.Vector3());
    clone.position.sub(center);
    holder.add(clone);
    holder.rotation.set(0.28, -0.58, 0.14);
    scene.add(holder);
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    scene.remove(holder);
    return url;
  };

  const icons: Partial<Record<HeldItem, string>> = {};

  // Master key & note 3D thumbnails
  const keyGroup = new THREE.Group();
  const keyMat = new THREE.MeshStandardMaterial({ color: 0xd8b354, metalness: 0.78, roughness: 0.25 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 10, 20), keyMat);
  ring.position.x = -0.34;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 10), keyMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.12;
  const toothA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.05), keyMat);
  toothA.position.set(0.28, -0.1, 0);
  const toothB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.05), keyMat);
  toothB.position.set(0.4, -0.08, 0);
  keyGroup.add(ring, shaft, toothA, toothB);
  icons.masterKey = snapshot(keyGroup);

  const noteGroup = new THREE.Group();
  const page = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.88, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xe8ddb8, roughness: 0.85 }),
  );
  noteGroup.add(page);
  icons.note = snapshot(noteGroup);
  onReady({ ...icons });

  const loader = new GLTFLoader();
  const glbMap: Array<{ item: HeldItem; model: string }> = [
    { item: 'torch', model: 'flashlight' },
    { item: 'hammer', model: 'hammer' },
  ];
  let remaining = glbMap.length;
  for (const entry of glbMap) {
    loader.load(
      modelUrl(entry.model),
      gltf => {
        icons[entry.item] = snapshot(gltf.scene);
        onReady({ ...icons });
        if (--remaining === 0) {
          renderer.dispose();
        }
      },
      undefined,
      () => {
        if (--remaining === 0) {
          renderer.dispose();
        }
      },
    );
  }
}

export function createHud() {
  const el = (id: string) => document.getElementById(id)!;
  const clock = el('clock'), info = el('info');
  clock.textContent = '12:00 a.m.';

  const dayBadge = document.createElement('div');
  dayBadge.id = 'tcp-day-hud';
  dayBadge.style.cssText =
    'position:fixed;top:14px;right:18px;z-index:9;pointer-events:none;' +
    'display:flex;align-items:center;gap:10px;' +
    'font-family:Georgia,serif;text-shadow:0 1px 4px #000;';
  const dayLabel = document.createElement('div');
  dayLabel.style.cssText = 'font-size:13px;letter-spacing:0.22em;color:#dfe6ff;opacity:0.86';
  const heartsRow = document.createElement('div');
  heartsRow.style.cssText = 'display:flex;gap:5px;font-size:13px;line-height:1';
  dayBadge.append(dayLabel, heartsRow);
  document.body.append(dayBadge);

  const setDay = (day: number, lives: number, maxDays = 3) => {
    dayLabel.textContent = `DAY ${day}`;
    dayLabel.style.color = lives <= 1 ? '#d96b6b' : '#dfe6ff';
    heartsRow.innerHTML = Array.from({ length: maxDays }, (_, idx) => {
      const alive = idx < lives;
      return `<span style="color:${alive ? '#d96b6b' : 'rgba(223,230,255,0.2)'}">♥</span>`;
    }).join('');
  };
  setDay(1, 3, 3);

  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px;z-index:9;font:11px Georgia,serif';

  const label = document.createElement('div');
  label.textContent = 'INVENTORY';
  label.style.cssText = 'color:#d9ccb2cc;letter-spacing:0.14em;font-size:10px;text-shadow:0 1px 3px #000';

  const staminaTrack = document.createElement('div');
  staminaTrack.style.cssText =
    'width:220px;height:6px;border-radius:99px;background:#17130fcc;border:1px solid #594b34;' +
    'overflow:hidden;opacity:0.45;transition:opacity 0.25s ease;box-shadow:0 1px 4px rgba(0,0,0,0.6)';
  const staminaFill = document.createElement('div');
  staminaFill.style.cssText =
    'width:100%;height:100%;background:linear-gradient(90deg,#c9a24b,#ebd07d);transition:width 0.08s linear';
  staminaTrack.append(staminaFill);

  const bag = document.createElement('div');
  bag.style.cssText = 'display:flex;gap:6px;padding:5px 7px;background:#12100dcc;border:1px solid #594b34;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.6)';
  wrap.append(staminaTrack, label, bag);
  document.body.append(wrap);

  const iconUrls: Partial<Record<HeldItem, string>> = {};
  for (const item of ITEM_SLOTS) iconUrls[item] = makeFallbackIcon(item);

  let lastList: string[] = [];
  let lastSelected: HeldItem = 'torch';
  let lastSelect: ((item: HeldItem) => void) | null = null;

  const renderSlots = () => {
    bag.replaceChildren();
    ITEM_SLOTS.forEach((item, index) => {
      const owned = lastList.includes(item);
      const isSelected = item === lastSelected;
      const button = document.createElement('button');
      button.type = 'button';
      button.title = ITEM_LABELS[item];
      button.disabled = !owned;
      button.style.cssText =
        `position:relative;width:48px;height:48px;padding:4px;border:2px solid ${isSelected ? '#e8c66a' : '#574a34'};` +
        `border-radius:6px;background:${isSelected ? '#4f3a1f' : '#1b1813'};` +
        `box-shadow:${isSelected ? '0 0 10px rgba(232,198,106,0.45)' : 'none'};` +
        `opacity:${owned ? '1' : '0.32'};cursor:${owned ? 'pointer' : 'default'};touch-action:manipulation`;

      const num = document.createElement('span');
      num.textContent = String(index + 1);
      num.style.cssText = 'position:absolute;left:4px;top:2px;font-size:10px;color:#d9ccb2;pointer-events:none;text-shadow:0 1px 2px #000';

      const img = document.createElement('img');
      img.alt = ITEM_LABELS[item];
      img.src = iconUrls[item] ?? '';
      img.style.cssText = 'width:100%;height:100%;object-fit:contain;pointer-events:none;display:block;filter:' + (owned ? 'none' : 'grayscale(1)');

      button.append(num, img);
      button.addEventListener('click', () => lastSelect?.(item));
      bag.append(button);
    });
  };

  renderGlbIcons(updated => {
    Object.assign(iconUrls, updated);
    if (lastSelect) renderSlots();
  });

  let lastClockText = '12:00 a.m.';
  on('hourChanged', ({ hour }) => {
    lastClockText = `${hour || 12}:00 a.m.`;
    clock.textContent = lastClockText;
  });
  return {
    setDay,
    prompt(text: string) { if (info.textContent !== text) info.textContent = text; },
    setClock(text: string, evil: boolean) {
      if (text !== lastClockText) {
        lastClockText = text;
        clock.textContent = text;
      }
      if (evil) {
        const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.008);
        clock.style.color = '#ff3b30';
        clock.style.textShadow = `0 0 ${Math.round(10 + pulse * 10)}px rgba(255,30,30,0.85),0 2px 6px #000`;
        clock.style.opacity = String(0.8 + pulse * 0.2);
      } else {
        clock.style.color = '#dfe6ff';
        clock.style.textShadow = '0 1px 4px #000';
        clock.style.opacity = '1';
      }
    },
    stamina(value: number, exhausted: boolean) {
      const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
      staminaFill.style.width = `${pct}%`;
      staminaTrack.style.opacity = value < 0.995 || exhausted ? '0.95' : '0.32';
      if (exhausted || value < 0.25) {
        staminaFill.style.background = 'linear-gradient(90deg,#a82a24,#e3574a)';
      } else {
        staminaFill.style.background = 'linear-gradient(90deg,#c9a24b,#ebd07d)';
      }
    },
    items(list: string[], selected: HeldItem, select: (item: HeldItem) => void) {
      lastList = list;
      lastSelected = selected;
      lastSelect = select;
      renderSlots();
    },
  };
}
