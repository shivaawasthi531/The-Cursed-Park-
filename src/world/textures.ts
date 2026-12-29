import * as THREE from 'three';
const S = 256;
const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
// tileable value noise
function noise(u: number, v: number, f: number) {
  const x = u * f, y = v * f, xi = Math.floor(x), yi = Math.floor(y);
  const s = (t: number) => t * t * (3 - 2 * t);
  const tx = s(x - xi), ty = s(y - yi);
  const h = (i: number, j: number) => hash(i % f, j % f);
  const l = THREE.MathUtils.lerp;
  return l(l(h(xi, yi), h(xi + 1, yi), tx), l(h(xi, yi + 1), h(xi + 1, yi + 1), tx), ty);
}
type Pattern = 'rough' | 'brick' | 'wood';
function height(u: number, v: number, p: Pattern) {
  const n = noise(u, v, 8) * 0.5 + noise(u, v, 32) * 0.3 + noise(u, v, 96) * 0.2;
  if (p === 'brick') {
    const row = Math.floor(v * 8), bx = (u * 4 + (row % 2) * 0.5) % 1;
    return (v * 8) % 1 < 0.1 || bx < 0.04 ? 0.1 : 0.6 + n * 0.4;
  }
  if (p === 'wood') return (u * 6) % 1 < 0.05 ? 0 : noise(u, v * 0.1, 64) * 0.6 + n * 0.4;
  return n;
}
function tex(data: Uint8ClampedArray<ArrayBuffer>, repeat: number, srgb = false) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  c.getContext('2d')!.putImageData(new ImageData(data, S, S), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// albedo + normal + roughness maps generated in code: no downloads
export function pbr(dark: number, light: number, p: Pattern = 'rough', repeat = 1, rough = 0.9, bump = 3) {
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = height(x / S, y / S, p);
  const at = (x: number, y: number) => h[((y + S) % S) * S + ((x + S) % S)];
  const albedo = new Uint8ClampedArray(S * S * 4), normal = albedo.slice(), roughness = albedo.slice();
  const a = [dark >> 16, (dark >> 8) & 255, dark & 255], b = [light >> 16, (light >> 8) & 255, light & 255];
  const n = new THREE.Vector3();
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, v = at(x, y);
    // canvas rows are flipped on upload, so the Y slope is reversed
    n.set((at(x - 1, y) - at(x + 1, y)) * bump, (at(x, y + 1) - at(x, y - 1)) * bump, 1).normalize();
    const nn = [n.x, n.y, n.z], r = (rough - v * 0.15) * 255;
    for (let k = 0; k < 3; k++) {
      albedo[i + k] = a[k] + (b[k] - a[k]) * v;
      normal[i + k] = nn[k] * 127.5 + 127.5;
      roughness[i + k] = r;
    }
    albedo[i + 3] = normal[i + 3] = roughness[i + 3] = 255;
  }
  return new THREE.MeshStandardMaterial({
    map: tex(albedo, repeat, true), normalMap: tex(normal, repeat), roughnessMap: tex(roughness, repeat),
  });
}
