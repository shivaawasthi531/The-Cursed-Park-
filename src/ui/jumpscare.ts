import * as THREE from 'three';
import { on } from '../shared/events';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { modelUrl } from '../world/models';

const BENCHES = [[3, 10.2], [-3, -20], [30, 3], [-42, -3]]; // same as map.ts
const VANISH_AT = 4.5;  // metres: she disappears when you get this close
const STUCK_TIME = 1.5; // seconds
const LUNGE_TIME = 0.28;
const RETURN_AFTER = 30; // seconds before she sits somewhere again

function loadGlbRig(name: string, targetHeight: number): {
  root: THREE.Group;
  updateMixer: (dt: number) => void;
} {
  const root = new THREE.Group();
  let mixer: THREE.AnimationMixer | null = null;
  new GLTFLoader().load(
    modelUrl(name),
    gltf => {
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      model.scale.setScalar(targetHeight / Math.max(size.y, 0.001));
      model.updateMatrixWorld(true);
      bounds.setFromObject(model);
      const center = bounds.getCenter(new THREE.Vector3());
      model.position.set(-center.x, -bounds.min.y, -center.z);
      model.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = object.receiveShadow = true;
        const mats = Array.isArray(object.material) ? object.material : [object.material];
        mats.forEach(mat => { mat.fog = false; });
      });
      root.add(model);
      if (gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(model);
        for (const clip of gltf.animations) mixer.clipAction(clip).play();
      }
    },
    undefined,
    error => console.error(`[jumpscare] Failed to load ${name} model:`, error),
  );
  return {
    root,
    updateMixer: (dt: number) => mixer?.update(dt),
  };
}

function createSitter() {
  const g = new THREE.Group();
  g.visible = false;
  const sitterRig = loadGlbRig('jumpscare_entity', 1.68);
  const caughtRig = loadGlbRig('entity', 1.78);
  caughtRig.root.visible = false;
  g.add(sitterRig.root, caughtRig.root);

  const scareLight = new THREE.PointLight(0xdceaff, 0, 5, 1.5);
  scareLight.position.set(0, 1.45, 0.85);
  g.add(scareLight);

  let lunging = false;
  let caughtActive = false;
  let lungeElapsed = 0;
  const lungeStart = new THREE.Vector3();
  const lungeEnd = new THREE.Vector3();

  const placeInFrontOfCamera = (camera: THREE.Camera, dist: number, jitter: number) => {
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();
    lungeEnd.copy(camera.position).addScaledVector(forward, dist);
    lungeEnd.y = camera.position.y - 1.38 + (Math.random() - 0.5) * jitter;
    lungeEnd.addScaledVector(right, (Math.random() - 0.5) * jitter);
    const dx = camera.position.x - g.position.x;
    const dz = camera.position.z - g.position.z;
    g.rotation.y = Math.atan2(dx, dz);
  };

  return {
    group: g,
    startLunge(camera: THREE.Camera) {
      sitterRig.root.visible = true;
      caughtRig.root.visible = false;
      caughtActive = false;
      scareLight.color.setHex(0xdceaff);
      scareLight.intensity = 12;
      lungeStart.copy(g.position);
      placeInFrontOfCamera(camera, 1.05, 0);
      lungeElapsed = 0;
      lunging = true;
      g.visible = true;
    },
    showCaught(camera: THREE.Camera, isGuard: boolean) {
      sitterRig.root.visible = isGuard;
      caughtRig.root.visible = !isGuard;
      caughtActive = true;
      scareLight.color.setHex(isGuard ? 0xff4233 : 0xdceaff);
      scareLight.intensity = 14;
      placeInFrontOfCamera(camera, 1.0, 0);
      g.position.copy(lungeEnd);
      const dx = camera.position.x - g.position.x;
      const dz = camera.position.z - g.position.z;
      g.rotation.y = Math.atan2(dx, dz);
      g.visible = true;
    },
    endScare() {
      lunging = false;
      caughtActive = false;
      scareLight.intensity = 0;
      sitterRig.root.visible = true;
      caughtRig.root.visible = false;
      g.visible = false;
    },
    update(dt: number, camera: THREE.Camera) {
      sitterRig.updateMixer(dt);
      caughtRig.updateMixer(dt);
      if (!lunging && !caughtActive) return;
      lungeElapsed += dt;
      const progress = THREE.MathUtils.smoothstep(lungeElapsed, 0, LUNGE_TIME);
      const jitter = lungeElapsed >= LUNGE_TIME ? 0.045 : 0.015;
      placeInFrontOfCamera(camera, 1.0, jitter);
      if (lungeElapsed < LUNGE_TIME && !caughtActive) {
        g.position.lerpVectors(lungeStart, lungeEnd, progress);
      } else {
        g.position.copy(lungeEnd);
      }
      const dx = camera.position.x - g.position.x;
      const dz = camera.position.z - g.position.z;
      g.rotation.y = Math.atan2(dx, dz);
      g.scale.setScalar(1 + Math.sin(lungeElapsed * 24) * 0.025);
    },
  };
}

function createCinematicOverlay(canvas: HTMLElement) {
  const overlay = document.createElement('canvas');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    zIndex: '10000',
    pointerEvents: 'none',
    display: 'none',
  });
  (canvas.parentElement ?? document.body).appendChild(overlay);
  const ctx = getOverlayContext(overlay);

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    overlay.width = Math.round(innerWidth * ratio);
    overlay.height = Math.round(innerHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  resize();
  addEventListener('resize', resize);

  function draw(elapsed: number, guard = false) {
    const width = innerWidth, height = innerHeight;
    ctx.clearRect(0, 0, width, height);

    const center = width * 0.5;
    const vignette = ctx.createRadialGradient(center, height * 0.46, height * 0.16, center, height * 0.48, height * 0.78);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, guard ? 'rgba(38, 4, 4, 0.86)' : 'rgba(2, 6, 8, 0.84)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    const glitch = (1 - THREE.MathUtils.smoothstep(elapsed, 0, LUNGE_TIME)) * 0.55 + (Math.sin(elapsed * 31) > 0.88 ? 0.65 : 0);
    if (glitch > 0.12) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let band = 0; band < 4; band++) {
        const y = ((elapsed * (0.7 + band * 0.13) + band * 0.31) % 1) * height;
        const bandHeight = Math.max(1, height * (0.0015 + band * 0.0007));
        ctx.fillStyle = band % 2 === 0
          ? `rgba(111, 212, 220, ${glitch * 0.22})`
          : `rgba(186, 98, 112, ${glitch * 0.18})`;
        ctx.fillRect(0, y, width, bandHeight);
      }
      ctx.restore();
    }

    for (let i = 0; i < 120; i++) {
      const noise = Math.abs(Math.sin(i * 127.1 + Math.floor(elapsed * 18) * 311.7));
      const x = noise * width;
      const y = Math.abs(Math.sin(i * 269.5 + 13.7)) * height;
      ctx.fillStyle = `rgba(220, 230, 229, ${noise * 0.1})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  return {
    show(progress: number, guard = false) {
      overlay.style.display = 'block';
      draw(progress, guard);
    },
    hide() {
      overlay.style.display = 'none';
    },
  };
}

function getOverlayContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create jumpscare overlay canvas');
  return context;
}

export function createJumpscare(
  scene: THREE.Scene,
  camera: THREE.Camera,
  canvas: HTMLElement,
  onJumpscare: () => void,
) {
  const sitter = createSitter();
  scene.add(sitter.group);
  const overlay = createCinematicOverlay(canvas);
  on('playerCaught', ({ enemyId }) => {
    const isGuard = enemyId === 'guard';
    sitter.showCaught(camera, isGuard);
    overlay.show(1, isGuard);
    window.setTimeout(() => {
      overlay.hide();
      sitter.endScare();
    }, 900);
  });
  let stuck = 0, wait = 0, last = -1, scareElapsed = 0;

  const distance = (i: number) =>
    Math.hypot(BENCHES[i][0] - camera.position.x, BENCHES[i][1] - camera.position.z);

  function sit() { // nearest bench that is still far enough to approach
    const far = BENCHES.map((_, i) => i)
      .filter(i => i !== last && distance(i) > 12)
      .sort((a, b) => distance(a) - distance(b));
    if (!far.length) return;
    last = far[0];
    sitter.group.position.set(BENCHES[last][0], 0, BENCHES[last][1]);
    sitter.group.rotation.set(0, 0, 0);
    sitter.group.scale.setScalar(1);
    sitter.group.visible = true;
  }

  // returns true while the player is stuck
  return (dt: number, hidden: boolean) => {
    sitter.update(dt, camera);
    if (stuck > 0) {
      stuck -= dt;
      scareElapsed += dt;
      overlay.show(scareElapsed);
      if (stuck <= 0) {
        overlay.hide();
        sitter.endScare();
        wait = RETURN_AFTER;
        return false;
      }
      return true;
    }
    if (!sitter.group.visible) {
      if ((wait -= dt) <= 0) sit();
      return false;
    }
    if (!hidden && distance(last) < VANISH_AT) {
      sitter.startLunge(camera);
      stuck = STUCK_TIME;
      scareElapsed = 0;
      overlay.show(0);
      onJumpscare();
      return true;
    }
    return false;
  };
}
