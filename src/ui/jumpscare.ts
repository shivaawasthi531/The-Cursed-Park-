import * as THREE from 'three';

const BENCHES = [[3, 10.2], [-3, -20], [30, 3], [-42, -3]]; // same as map.ts
const VANISH_AT = 4.5;  // metres: she disappears when you get this close
const STUCK_TIME = 3;   // seconds
const LUNGE_TIME = 0.32;
const RETURN_AFTER = 30; // seconds before she sits somewhere again

// A hooded, featureless figure, facing -z.
function createSitter() {
  const g = new THREE.Group();
  const dress = new THREE.MeshStandardMaterial({ color: 0x090b0d, roughness: 1, emissive: 0x010203 });
  const veil = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 1, emissive: 0x020304 });
  const shadow = new THREE.MeshBasicMaterial({ color: 0x010203 });
  const part = (
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    tilt = 0,
    scale?: THREE.Vector3,
  ) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.x = tilt;
    if (scale) o.scale.copy(scale);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  const limb = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);

  part(new THREE.CylinderGeometry(0.2, 0.31, 0.77, 16), dress, 0, 0.57, 0.05, 0,
    new THREE.Vector3(1, 1, 0.82));                                    // pooled robe
  part(new THREE.SphereGeometry(0.29, 20, 16), veil, 0, 1.02, 0.035,
    0, new THREE.Vector3(1, 0.72, 0.78));                              // sloped shoulders
  part(limb(0.19, 0.4), dress, 0, 0.98, 0.02, -0.12);                 // hunched torso
  part(limb(0.1, 0.62), veil, 0, 0.94, 0.25, 0.03);                   // hanging cloak
  part(new THREE.SphereGeometry(0.205, 24, 20), veil, 0, 1.43, 0.035,
    0, new THREE.Vector3(1, 1.15, 0.95));                             // deep hood
  part(new THREE.SphereGeometry(0.115, 20, 16), shadow, 0, 1.405, -0.122,
    0, new THREE.Vector3(1, 1.2, 0.3));                               // featureless face void
  part(new THREE.TorusGeometry(0.13, 0.018, 8, 24), veil, 0, 1.405, -0.15,
    0, new THREE.Vector3(0.85, 1.18, 1));                             // hood opening
  for (const s of [-1, 1]) {
    part(limb(0.09, 0.34), dress, s * 0.11, 0.65, -0.16, Math.PI / 2); // thigh
    part(limb(0.07, 0.42), dress, s * 0.11, 0.32, -0.39);              // shin
    part(limb(0.055, 0.44), veil, s * 0.24, 0.9, -0.07, 0.55);         // draped arm
    part(new THREE.SphereGeometry(0.05, 12, 10), shadow, s * 0.17, 0.68, -0.21); // shadowed hand
    for (let finger = 0; finger < 3; finger++) {
      part(limb(0.012, 0.07), dress, s * (0.15 + finger * 0.025), 0.62, -0.245);
    }
  }
  return g;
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

  function drawFigure(x: number, base: number, size: number, blur: number, opacity: number) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.filter = `blur(${blur}px)`;
    const cloak = ctx.createLinearGradient(x - size * 0.4, base - size, x + size * 0.32, base);
    cloak.addColorStop(0, '#111719');
    cloak.addColorStop(0.35, '#050708');
    cloak.addColorStop(1, '#010203');
    ctx.fillStyle = cloak;

    ctx.beginPath();
    ctx.moveTo(x, base - size);
    ctx.quadraticCurveTo(x - size * 0.06, base - size * 0.94, x - size * 0.12, base - size * 0.84);
    ctx.quadraticCurveTo(x - size * 0.18, base - size * 0.77, x - size * 0.15, base - size * 0.68);
    ctx.quadraticCurveTo(x - size * 0.12, base - size * 0.58, x - size * 0.07, base - size * 0.57);
    ctx.lineTo(x + size * 0.07, base - size * 0.57);
    ctx.quadraticCurveTo(x + size * 0.13, base - size * 0.60, x + size * 0.15, base - size * 0.68);
    ctx.quadraticCurveTo(x + size * 0.18, base - size * 0.78, x + size * 0.12, base - size * 0.84);
    ctx.quadraticCurveTo(x + size * 0.06, base - size * 0.94, x, base - size);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x - size * 0.075, base - size * 0.82);
    ctx.quadraticCurveTo(x, base - size * 0.86, x + size * 0.075, base - size * 0.82);
    ctx.lineTo(x + size * 0.055, base - size * 0.66);
    ctx.quadraticCurveTo(x, base - size * 0.62, x - size * 0.055, base - size * 0.66);
    ctx.closePath();
    ctx.fillStyle = '#000203';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x - size * 0.09, base - size * 0.64);
    ctx.quadraticCurveTo(x - size * 0.17, base - size * 0.72, x - size * 0.24, base - size * 0.68);
    ctx.quadraticCurveTo(x - size * 0.32, base - size * 0.64, x - size * 0.37, base - size * 0.50);
    ctx.lineTo(x - size * 0.43, base - size * 0.27);
    ctx.quadraticCurveTo(x - size * 0.46, base - size * 0.20, x - size * 0.40, base - size * 0.19);
    ctx.quadraticCurveTo(x - size * 0.35, base - size * 0.20, x - size * 0.34, base - size * 0.27);
    ctx.lineTo(x - size * 0.27, base - size * 0.47);
    ctx.lineTo(x - size * 0.22, base - size * 0.24);
    ctx.lineTo(x - size * 0.19, base);
    ctx.lineTo(x - size * 0.035, base);
    ctx.lineTo(x - size * 0.015, base - size * 0.31);
    ctx.lineTo(x + size * 0.025, base - size * 0.31);
    ctx.lineTo(x + size * 0.05, base);
    ctx.lineTo(x + size * 0.20, base);
    ctx.lineTo(x + size * 0.17, base - size * 0.25);
    ctx.lineTo(x + size * 0.23, base - size * 0.47);
    ctx.lineTo(x + size * 0.32, base - size * 0.25);
    ctx.quadraticCurveTo(x + size * 0.34, base - size * 0.19, x + size * 0.40, base - size * 0.19);
    ctx.quadraticCurveTo(x + size * 0.46, base - size * 0.20, x + size * 0.43, base - size * 0.27);
    ctx.lineTo(x + size * 0.37, base - size * 0.50);
    ctx.quadraticCurveTo(x + size * 0.32, base - size * 0.64, x + size * 0.24, base - size * 0.68);
    ctx.quadraticCurveTo(x + size * 0.17, base - size * 0.72, x + size * 0.09, base - size * 0.64);
    ctx.closePath();
    ctx.fillStyle = cloak;
    ctx.fill();
    ctx.strokeStyle = 'rgba(177, 201, 202, 0.22)';
    ctx.lineWidth = Math.max(1, size * 0.004);
    ctx.stroke();
    ctx.restore();
  }

  function draw(elapsed: number) {
    const width = innerWidth, height = innerHeight;
    const approach = THREE.MathUtils.smoothstep(elapsed, 0, LUNGE_TIME);
    ctx.clearRect(0, 0, width, height);

    const background = ctx.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#182023');
    background.addColorStop(0.48, '#0b1012');
    background.addColorStop(1, '#020304');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    const center = width * 0.5;
    const backlight = ctx.createRadialGradient(width * 0.12, height * 0.43, 0, width * 0.2, height * 0.45, height * 0.82);
    backlight.addColorStop(0, 'rgba(210, 223, 222, 0.70)');
    backlight.addColorStop(0.2, 'rgba(140, 164, 165, 0.35)');
    backlight.addColorStop(0.55, 'rgba(52, 69, 72, 0.12)');
    backlight.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = backlight;
    ctx.fillRect(0, 0, width, height);

    const mist = ctx.createLinearGradient(0, height * 0.32, width, height * 0.66);
    mist.addColorStop(0, 'rgba(190, 208, 207, 0.16)');
    mist.addColorStop(0.38, 'rgba(118, 141, 143, 0.05)');
    mist.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, height * 0.2, width, height * 0.6);

    const figureSize = height * (0.5 + approach * 0.49);
    const base = height * 1.06;
    const motion = 1 - approach;
    drawFigure(center - width * 0.018 * motion, base + height * 0.025 * motion, figureSize * 0.98, 16, 0.25 * motion);
    drawFigure(center + width * 0.014 * motion, base + height * 0.012 * motion, figureSize, 9 + motion * 4, 0.52);
    drawFigure(center, base, figureSize, 3, 0.98);

    const glitch = motion * 0.6 + (Math.sin(elapsed * 31) > 0.92 ? 0.7 : 0);
    if (glitch > 0.12) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let band = 0; band < 4; band++) {
        const y = ((elapsed * (0.7 + band * 0.13) + band * 0.31) % 1) * height;
        const bandHeight = Math.max(1, height * (0.0015 + band * 0.0007));
        ctx.fillStyle = band % 2 === 0
          ? `rgba(111, 212, 220, ${glitch * 0.19})`
          : `rgba(186, 98, 112, ${glitch * 0.12})`;
        ctx.fillRect(0, y, width, bandHeight);
        ctx.fillRect(width * 0.35, y + bandHeight, width * 0.4, bandHeight * 1.5);
      }
      ctx.restore();
    }

    for (let i = 0; i < 180; i++) {
      const noise = Math.abs(Math.sin(i * 127.1 + Math.floor(elapsed * 18) * 311.7));
      const x = noise * width;
      const y = Math.abs(Math.sin(i * 269.5 + 13.7)) * height;
      ctx.fillStyle = `rgba(220, 230, 229, ${noise * 0.12})`;
      ctx.fillRect(x, y, 1, 1);
    }

    const vignette = ctx.createRadialGradient(center, height * 0.46, height * 0.1, center, height * 0.48, height * 0.78);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.86)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  return {
    show(progress: number) {
      overlay.style.display = 'block';
      draw(progress);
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
  sitter.visible = false;
  scene.add(sitter);
  const overlay = createCinematicOverlay(canvas);
  let stuck = 0, wait = 0, last = -1, scareElapsed = 0;

  const distance = (i: number) =>
    Math.hypot(BENCHES[i][0] - camera.position.x, BENCHES[i][1] - camera.position.z);

  function sit() { // nearest bench that is still far enough to approach
    const far = BENCHES.map((_, i) => i)
      .filter(i => i !== last && distance(i) > 12)
      .sort((a, b) => distance(a) - distance(b));
    if (!far.length) return;
    last = far[0];
    sitter.position.set(BENCHES[last][0], 0, BENCHES[last][1]);
    sitter.rotation.set(0, 0, 0);
    sitter.scale.setScalar(1);
    sitter.visible = true;
  }

  // returns true while the player is stuck
  return (dt: number, hidden: boolean) => {
    if (stuck > 0) {
      stuck -= dt;
      scareElapsed += dt;
      overlay.show(scareElapsed);
      if (stuck <= 0) {
        overlay.hide();
        wait = RETURN_AFTER;
        return false;
      }
      return true;
    }
    if (!sitter.visible) {
      if ((wait -= dt) <= 0) sit();
      return false;
    }
    if (!hidden && distance(last) < VANISH_AT) {
      sitter.visible = false;
      stuck = STUCK_TIME;
      scareElapsed = 0;
      overlay.show(0);
      onJumpscare();
      return true;
    }
    return false;
  };
}