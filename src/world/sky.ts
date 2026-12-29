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
  scene.background = new THREE.Color(0x0d1525);
  scene.fog = new THREE.FogExp2(0x0d1525, CONFIG.fog);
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

  const light = new THREE.DirectionalLight(0x9db4ff, 1.4);
  light.position.copy(dir).multiplyScalar(120);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -100, right: 100, top: 100, bottom: -100, far: 260 });
  light.shadow.normalBias = 0.08;
  scene.add(sky, light, new THREE.HemisphereLight(0x33477a, 0x0a0f0a, 0.7));

  const map = glow('140,160,200');
  const puffs = Array.from({ length: 45 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, opacity: 0 }));
    s.position.set((Math.random() - 0.5) * 44, 0.6 + Math.random() * 1.4, (Math.random() - 0.5) * 44);
    s.scale.set(10, 4, 1);
    scene.add(s);
    return s;
  });

  return (dt: number, eye: THREE.Vector3) => {
    sky.position.copy(eye);
    const wrap = (v: number, c: number) => THREE.MathUtils.euclideanModulo(v - c + 22, 44) - 22 + c;
    for (const p of puffs) { // mist stays around the player
      p.position.x = wrap(p.position.x + dt * 0.3, eye.x);
      p.position.z = wrap(p.position.z, eye.z);
      p.material.opacity = 0.14 * THREE.MathUtils.smoothstep(p.position.distanceTo(eye), 2, 10);
    }
  };
}