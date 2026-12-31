import * as THREE from 'three';
import { CONFIG } from '../shared/config';

function glow(color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, `rgba(${color},1)`);
  r.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createSky(scene: THREE.Scene) {
  scene.background = new THREE.Color(0x080c15);
  scene.fog = new THREE.FogExp2(0x0b101a, CONFIG.fog);
  const sky = new THREE.Group();
  const dir = new THREE.Vector3(-0.4, 0.55, -0.7).normalize();

  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0xf1f3ff, fog: false }));
  moon.position.copy(dir).multiplyScalar(45);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow('150,175,255'), opacity: 0.55, fog: false, depthWrite: false }));
  halo.position.copy(moon.position);
  halo.scale.setScalar(14);

  const pts: number[] = [];
  for (let i = 0; i < 300; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(50);
    pts.push(v.x, Math.abs(v.y), v.z);
  }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)),
    new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, fog: false }));
  sky.add(moon, halo, stars);

  const light = new THREE.DirectionalLight(0x778aa8, 0.68);
  light.position.copy(dir).multiplyScalar(120);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -82, right: 82, top: 82, bottom: -82, near: 0.5, far: 230 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias = -0.00015;
  light.shadow.normalBias = 0.045;
  light.shadow.normalBias = 0.08;
  scene.add(sky, light, new THREE.HemisphereLight(0x242e46, 0x070a08, 0.38));

  const map = glow('140,160,200');
  const puffs = Array.from({ length: 24 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, opacity: 0 }));
    s.position.set((Math.random() - 0.5) * 44, 0.6 + Math.random() * 1.4, (Math.random() - 0.5) * 44);
    s.scale.set(11, 3.4, 1);
    scene.add(s);
    return s;
  });
  // A single inexpensive Points draw adds sparse drifting dust inside lamp pools.
  const dustCount = 72;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustRise = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 4.5 + Math.random() * 10.5;
    dustPositions[i * 3] = Math.cos(angle) * radius;
    dustPositions[i * 3 + 1] = 0.25 + Math.random() * 3.1;
    dustPositions[i * 3 + 2] = Math.sin(angle) * radius;
    dustRise[i] = 0.018 + Math.random() * 0.045;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
    map, color: 0x9ca6a6, size: 0.018, sizeAttenuation: true, transparent: true, opacity: 0.12, depthWrite: false,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  const baseFogColor = new THREE.Color(0x0b101a);
  const encounterFogColor = new THREE.Color(0x101b2b);
  return (dt: number, eye: THREE.Vector3, danger = 0) => {
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = CONFIG.fog + danger * 0.005;
      scene.fog.color.copy(baseFogColor).lerp(encounterFogColor, danger * 0.72);
    }
    sky.position.copy(eye);
    dust.position.set(eye.x, 0, eye.z);
    const wrap = (v: number, c: number) => THREE.MathUtils.euclideanModulo(v - c + 22, 44) - 22 + c;
    for (const p of puffs) { // mist stays around the player
      p.position.x = wrap(p.position.x + dt * 0.3, eye.x);
      p.position.z = wrap(p.position.z, eye.z);
      p.material.opacity = (0.11 + danger * 0.035) * THREE.MathUtils.smoothstep(p.position.distanceTo(eye), 2, 10);
    }
    const positions = dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i += 1) {
      const y = positions.getY(i) + dustRise[i] * dt;
      positions.setY(i, y > 3.5 ? 0.2 : y);
      positions.setX(i, positions.getX(i) + Math.sin(i * 1.71 + y) * dt * 0.018);
    }
    positions.needsUpdate = true;
  };
}
