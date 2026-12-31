import * as THREE from 'three';
import { emit, on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { CONFIG } from '../shared/config';
import { loadModel } from '../world/models';

function makeCrtMaterial(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tFeed: { value: map },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tFeed;
      uniform float uTime;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        vec2 uv = c * (1.0 + 0.14 * r2) + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          gl_FragColor = vec4(0.02, 0.02, 0.025, 1.0);
          return;
        }
        float ca = 0.003;
        float r = texture2D(tFeed, uv + vec2(ca, 0.0)).r;
        float g = texture2D(tFeed, uv).g;
        float b = texture2D(tFeed, uv - vec2(ca, 0.0)).b;
        float luma = dot(vec3(r, g, b), vec3(0.299, 0.587, 0.114));
        // Night-vision gain so dark outdoor park cameras read clearly on the monitor.
        float boosted = pow(clamp(luma * 2.2, 0.0, 1.0), 0.78);
        float scan = 0.92 + 0.08 * sin(uv.y * 220.0 + uTime * 8.0);
        float grain = (hash(uv * 160.0 + uTime * 19.0) - 0.5) * 0.05;
        float v = clamp(boosted * scan + grain + 0.03, 0.0, 1.0);
        vec3 col = vec3(v * 0.86, v * 0.98, v * 0.86);
        col.r += (r - g) * 0.25;
        col.b += (b - g) * 0.25;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    fog: false,
  });
}

const CAM_LABELS = ['CAM 1: NORTH GATE', 'CAM 2: SOUTH GATE', 'CAM 3: WEST PARK', 'CAM 4: CODE WALL'];

function makeCamLabelTexture(text: string, isCodeCam: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#15181a'; ctx.fillRect(0, 0, 512, 64);
  ctx.strokeStyle = isCodeCam ? '#e8c66a' : '#756649';
  ctx.lineWidth = 5; ctx.strokeRect(3, 3, 506, 58);
  ctx.fillStyle = isCodeCam ? '#f4c55b' : '#f0e6cc';
  ctx.font = 'bold 28px Georgia';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 32);
  return new THREE.CanvasTexture(canvas);
}

export function createCctvRoom(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const room = CONFIG.houses[4];
  let access = false;
  let codeSpotted = false;
  let keyTaken = false;
  let totalTime = 0;
  let renderCooldown = 0;
  let activeCam = 0;
  let checkingTimer = 0;
  let alertActive = false;
  let lastAlertCam = -1;
  on('puzzleSolved', ({ reward }) => { if (reward === 'cctvAccess') access = true; });

  // Blood-red top-of-screen alert banner when player checks the CCTV monitor.
  let banner: HTMLDivElement | null = null;
  if (typeof document !== 'undefined') {
    banner = document.createElement('div');
    banner.textContent = 'She is coming to check — Hide!!';
    banner.style.cssText =
      'position:fixed;top:24px;left:50%;transform:translateX(-50%);z-index:20;' +
      'padding:10px 26px;color:#ff1e1e;font:bold 26px Georgia,serif;letter-spacing:0.06em;' +
      'text-shadow:0 0 14px #7f0000,0 2px 6px #000;pointer-events:none;display:none;' +
      'background:linear-gradient(90deg,transparent,rgba(55,0,0,0.68),transparent);border-radius:6px;';
    document.body.append(banner);
  }

  // Grounded wooden code board near the main north path (visible to Cam 4, never floating in mid-air).
  const cabinetCode = `${100 + Math.floor(Math.random() * 899)}`;
  const codePost = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 1.07, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x3b2c1d, roughness: 0.92 }),
  );
  codePost.position.set(-4.6, 0.535, -18);
  scene.add(codePost);
  const codeBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.76, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x241e18, roughness: 0.9 }),
  );
  codeBoard.position.set(-4.6, 1.45, -18);
  scene.add(codeBoard);
  const wallCodeCanvas = document.createElement('canvas');
  wallCodeCanvas.width = 256; wallCodeCanvas.height = 128;
  const wg = wallCodeCanvas.getContext('2d')!;
  wg.fillStyle = '#1b1815'; wg.fillRect(0, 0, 256, 128);
  wg.fillStyle = '#d4d0c2'; wg.font = 'bold 58px Georgia'; wg.textAlign = 'center'; wg.textBaseline = 'middle';
  wg.fillText(cabinetCode, 128, 64);
  const wallCodeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.36, 0.64),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(wallCodeCanvas) }),
  );
  wallCodeMesh.position.set(-4.6, 1.45, -17.94);
  scene.add(wallCodeMesh);

  // Master key cabinet cleanly to the right of the monitor desk.
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.45), new THREE.MeshStandardMaterial({ color: 0x303331, metalness: 0.55, roughness: 0.62 }));
  cabinet.position.set(room.x + 2.85, 0.9, room.z - 2.35); scene.add(cabinet);
  const cabinetDoor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.22, 0.08), new THREE.MeshStandardMaterial({ color: 0x524838, metalness: 0.45 }));
  cabinetDoor.position.set(room.x + 2.85, 0.9, room.z - 2.1); scene.add(cabinetDoor);
  const key = new THREE.Group();
  const keyMat = new THREE.MeshStandardMaterial({ color: 0xd8b354, metalness: 0.82, roughness: 0.22 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16), keyMat); ring.position.y = 0.55; key.add(ring);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), keyMat); shaft.rotation.z = Math.PI / 2; key.add(shaft);
  key.position.set(room.x + 2.85, 1.1, room.z - 2.0); key.visible = false; scene.add(key);

  // Single large desk + single real-time tv_cctv_monitor.glb screen.
  const desk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.1), new THREE.MeshStandardMaterial({ color: 0x302419, roughness: 0.88 }));
  desk.position.set(room.x - 0.25, 0.96, room.z - 2.32);
  desk.receiveShadow = true;
  scene.add(desk);

  const hintCanvas = document.createElement('canvas'); hintCanvas.width = 768; hintCanvas.height = 112;
  const hg = hintCanvas.getContext('2d')!;
  hg.fillStyle = '#181a1c'; hg.fillRect(0, 0, 768, 112);
  hg.strokeStyle = '#9b8358'; hg.lineWidth = 6; hg.strokeRect(4, 4, 760, 104);
  hg.fillStyle = '#f2e6c8'; hg.font = 'bold 26px Georgia'; hg.textAlign = 'center';
  hg.fillText('LIVE SECURITY FEED — WATCH FOR CAM 4 CODE', 384, 42);
  hg.fillStyle = '#e06c58'; hg.font = 'bold 19px sans-serif';
  hg.fillText('Press E near the TV to switch camera / log code  ·  Hide if she comes!', 384, 80);
  const hintSign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.54), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hintCanvas) }));
  hintSign.position.set(room.x - 0.25, 2.58, room.z - 2.38);
  scene.add(hintSign);

  const cameraSpecs = [
    { position: { x: 2.35, y: 3.4, z: -CONFIG.park + 1.2 }, target: { x: 0, y: 1.2, z: -CONFIG.park + 14 } },
    { position: { x: -2.35, y: 3.4, z: CONFIG.park - 1.2 }, target: { x: 0, y: 1.2, z: CONFIG.park - 14 } },
    { position: { x: -30, y: 8, z: 20 }, target: { x: -12, y: 0, z: 0 } },
    { position: { x: -4.6, y: 1.75, z: -14.8 }, target: { x: -4.6, y: 1.45, z: -18 } },
  ];
  const cameras = cameraSpecs.map(spec => {
    const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.2, 110);
    camera.position.set(spec.position.x, spec.position.y, spec.position.z);
    camera.lookAt(spec.target.x, spec.target.y, spec.target.z);
    return camera;
  });

  const renderTarget = new THREE.WebGLRenderTarget(320, 180, { depthBuffer: true, stencilBuffer: false });
  const crtMat = makeCrtMaterial(renderTarget.texture);
  // Rotate tv_cctv_monitor.glb sideways so its front CRT bezel faces the room, tucked cleanly behind the live screen.
  const tvHousing = loadModel('tv_cctv_monitor', 1.08);
  tvHousing.position.set(room.x - 0.25, 1.03, room.z - 2.66);
  tvHousing.rotation.y = -Math.PI / 2;
  scene.add(tvHousing);

  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(1.74, 1.04, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.55, metalness: 0.45 }),
  );
  bezel.position.set(room.x - 0.25, 1.62, room.z - 2.04);
  scene.add(bezel);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.92), crtMat);
  screen.position.set(room.x - 0.25, 1.62, room.z - 1.98);
  scene.add(screen);

  const labelTextures = CAM_LABELS.map((lbl, idx) => makeCamLabelTexture(lbl, idx === 3));
  const labelMat = new THREE.MeshBasicMaterial({ map: labelTextures[0] });
  const camLabel = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.22), labelMat);
  camLabel.position.set(room.x - 0.25, 2.24, room.z - 2.0);
  scene.add(camLabel);

  const interact = (p: Vec3, use: boolean): string => {
    const nearMonitor = Math.hypot(p.x - (room.x - 0.25), p.z - (room.z - 1.6)) < 2.6;
    if (nearMonitor) {
      checkingTimer = 3.5;
      if (!alertActive || lastAlertCam !== activeCam) {
        alertActive = true;
        lastAlertCam = activeCam;
        emit('cctvAlert', { cameraIndex: activeCam, active: true, position: { x: room.x, y: 0, z: room.z + room.d / 2 + 0.8 } });
      }
      if (use) {
        if (access && !codeSpotted && activeCam === 3) {
          codeSpotted = true;
          emit('clueFound', { id: 'cctv-cabinet-code', text: `CCTV Cam 4 cabinet code: ${cabinetCode}` });
          return `Code ${cabinetCode} logged from Cam 4! Cabinet unlocked.`;
        }
        activeCam = (activeCam + 1) % cameras.length;
        labelMat.map = labelTextures[activeCam];
        lastAlertCam = activeCam;
        emit('cctvAlert', { cameraIndex: activeCam, active: true, position: { x: room.x, y: 0, z: room.z + room.d / 2 + 0.8 } });
      }
      if (access && !codeSpotted && activeCam === 3) {
        return `Cam 4 shows code ${cabinetCode} — press E to log it!`;
      }
      return `Live feed: ${CAM_LABELS[activeCam]} — press E to switch camera`;
    }

    const distance = Math.hypot(p.x - (room.x + 2.85), p.z - (room.z - 2.0));
    if (distance > 1.5) return '';
    if (!access) return 'The cabinet is locked. Find the mirror anomaly and return with CCTV access.';
    if (!codeSpotted) return 'Cabinet keypad needs the 3-digit code from Cam 4 on the TV monitor.';
    if (keyTaken) return 'The cabinet is empty. The master key is in your inventory.';
    if (use) {
      keyTaken = true; key.visible = false; cabinetDoor.rotation.y = 0.85;
      emit('puzzleSolved', { reward: 'masterKey' });
      return 'Master key taken from the CCTV cabinet.';
    }
    return 'Press E to take the master key from the cabinet';
  };

  const update = (dt: number, playerPos?: Vec3): void => {
    totalTime += dt;
    if (checkingTimer > 0) {
      checkingTimer = Math.max(0, checkingTimer - dt);
      if (banner) {
        banner.style.display = 'block';
        banner.style.opacity = String(0.72 + 0.28 * Math.sin(totalTime * 7.5));
      }
      if (checkingTimer === 0 && alertActive) {
        alertActive = false;
        lastAlertCam = -1;
        emit('cctvAlert', { cameraIndex: -1, active: false, position: { x: room.x, y: 0, z: room.z } });
        if (banner) banner.style.display = 'none';
      }
    }
    key.rotation.y = Math.sin(totalTime * 2.2) * 0.16;
    if (access && codeSpotted && !keyTaken) key.visible = true;
    crtMat.uniforms.uTime.value = totalTime;

    // Only render offscreen CCTV feed when player is near/inside the CCTV Room (~10 fps).
    if (playerPos && Math.hypot(playerPos.x - room.x, playerPos.z - room.z) > 12) return;
    renderCooldown -= dt;
    if (renderCooldown > 0) return;
    renderCooldown = 0.1;

    const prevVisible = screen.visible;
    screen.visible = false;
    const previousTarget = renderer.getRenderTarget();
    const previousAutoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(renderTarget);
    renderer.render(scene, cameras[activeCam]);
    renderer.setRenderTarget(previousTarget);
    renderer.autoClear = previousAutoClear;
    screen.visible = prevVisible;
  };

  return Object.assign(interact, { update, hasAccess: () => access, hasKey: () => keyTaken });
}
