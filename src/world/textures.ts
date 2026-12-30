import * as THREE from 'three';

const SIZE = 256;
export type Pattern = 'rough' | 'brick' | 'wood' | 'stone' | 'bark' | 'rust' | 'paint' | 'grass';

export interface PbrOptions {
  seed?: number;
  tileM?: number;
  accent?: number;
  weather?: number;
  anisotropy?: number;
}

export interface GeneratedMaps {
  width: number;
  height: number;
  albedo: Uint8ClampedArray<ArrayBuffer>;
  normal: Uint8ClampedArray<ArrayBuffer>;
  roughness: Uint8ClampedArray<ArrayBuffer>;
}

interface Octave {
  x: number;
  y: number;
  weight: number;
  offsetX: number;
  offsetY: number;
}

function hashInt(x: number, y: number, seed: number): number {
  let value = Math.imul(x ^ seed, 0x45d9f3b);
  value = Math.imul(value ^ y, 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

function gradientNoise(u: number, v: number, nx: number, ny: number, seed: number): number {
  const x = u * nx, y = v * ny;
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const corner = (cx: number, cy: number, dx: number, dy: number) => {
    const angle = hashInt(wrap(cx, nx), wrap(cy, ny), seed) * Math.PI * 2;
    return Math.cos(angle) * dx + Math.sin(angle) * dy;
  };
  const a = corner(ix, iy, fx, fy);
  const b = corner(ix + 1, iy, fx - 1, fy);
  const c = corner(ix, iy + 1, fx, fy - 1);
  const d = corner(ix + 1, iy + 1, fx - 1, fy - 1);
  const sx = fade(fx), sy = fade(fy);
  const lower = a + (b - a) * sx;
  const upper = c + (d - c) * sx;
  return THREE.MathUtils.clamp(0.5 + (lower + (upper - lower) * sy) * 0.72, 0, 1);
}

function makeOctaves(seed: number): Octave[] {
  const frequency = 5 + Math.floor(hashInt(2, 7, seed) * 3);
  const octaveRatios = [1, 1.93, 3.74, 7.61];
  const weights = [0.48, 0.29, 0.15, 0.08];
  return octaveRatios.map((ratio, index) => {
    const jitter = 0.82 + hashInt(index, 19, seed) * 0.36;
    const x = Math.max(2, Math.round(frequency * ratio));
    const y = Math.max(2, x + (hashInt(index, 11, seed) > 0.5 ? 1 : -1));
    return {
      x,
      y,
      weight: weights[index] * jitter,
      offsetX: hashInt(index, 31, seed),
      offsetY: hashInt(index, 43, seed),
    };
  });
}

function fractal(u: number, v: number, octaves: Octave[], seed: number): number {
  let value = 0, total = 0;
  for (let i = 0; i < octaves.length; i++) {
    const octave = octaves[i];
    value += gradientNoise(u + octave.offsetX, v + octave.offsetY, octave.x, octave.y, seed + i * 977) * octave.weight;
    total += octave.weight;
  }
  return value / total;
}

function cellHash(x: number, y: number, nx: number, ny: number, seed: number): number {
  return hashInt(wrap(x, nx), wrap(y, ny), seed);
}

function stoneFields(u: number, v: number, seed: number, octaves: Octave[]): { height: number; joint: number; crack: number } {
  const nx = 7, ny = 6, x = u * nx, y = v * ny;
  const ix = Math.floor(x), iy = Math.floor(y);
  let nearest = Infinity, second = Infinity;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox, cy = iy + oy;
      const jx = cellHash(cx, cy, nx, ny, seed) * 0.58 + 0.21;
      const jy = cellHash(cx, cy, nx, ny, seed ^ 0x51ed) * 0.58 + 0.21;
      const dx = cx + jx - x, dy = cy + jy - y;
      const distance = dx * dx + dy * dy;
      if (distance < nearest) {
        second = nearest;
        nearest = distance;
      } else if (distance < second) second = distance;
    }
  }
  const edgeDistance = Math.sqrt(second) - Math.sqrt(nearest);
  const joint = 1 - THREE.MathUtils.smoothstep(edgeDistance, 0.045, 0.14);
  const crack = 1 - THREE.MathUtils.smoothstep(edgeDistance, 0.004, 0.018);
  return {
    height: 0.52 + fractal(u, v, octaves, seed) * 0.36 - joint * 0.2,
    joint,
    crack,
  };
}

function materialSeed(dark: number, light: number, seed?: number): number {
  if (seed !== undefined) return seed >>> 0;
  return (Math.imul(dark, 0x45d9f3b) ^ Math.imul(light, 0x119de1f3)) >>> 0;
}

export function generateMaps(
  dark: number,
  light: number,
  pattern: Pattern = 'rough',
  rough = 0.9,
  bump = 3,
  options: PbrOptions = {},
): GeneratedMaps {
  const seed = materialSeed(dark, light, options.seed);
  const weather = THREE.MathUtils.clamp(options.weather ?? 0.25, 0, 1);
  const accent = THREE.MathUtils.clamp(options.accent ?? 0.35, 0, 1);
  const octaveSet = makeOctaves(seed);
  const stoneOctaves = makeOctaves(seed ^ 0x3a1);
  const warpA = makeOctaves(seed ^ 0x197);
  const warpB = makeOctaves(seed ^ 0x2d3);
  const heights = new Float32Array(SIZE * SIZE);
  const tones = new Float32Array(SIZE * SIZE);
  const wets = new Float32Array(SIZE * SIZE);
  const accents = new Float32Array(SIZE * SIZE);
  const a = [(dark >> 16) & 255, (dark >> 8) & 255, dark & 255];
  const b = [(light >> 16) & 255, (light >> 8) & 255, light & 255];

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE, v = y / SIZE, i = y * SIZE + x;
      const warpX = (fractal(u + 0.13, v + 0.37, warpA, seed ^ 0x741) - 0.5) * 0.06;
      const warpY = (fractal(u + 0.67, v + 0.09, warpB, seed ^ 0xb17) - 0.5) * 0.06;
      const uu = (u + warpX + 1) % 1, vv = (v + warpY + 1) % 1;
      const broad = fractal(uu, vv, octaveSet, seed);
      const speckle = hashInt(x, y, seed ^ 0x3d5) - 0.5;
      let height = broad, tone = broad, wet = 0.35 + broad * 0.25, weathering = 0;

      if (pattern === 'brick') {
        const row = Math.floor(vv * 8), rows = 8;
        const rowOffset = 0.37 + (cellHash(0, row, 1, rows, seed ^ 0xa2d) - 0.5) * 0.24 * Math.sin(Math.PI * vv);
        const bx = (uu * 5 + rowOffset) % 1;
        const by = vv * rows % 1;
        const brickX = Math.floor(uu * 5 + rowOffset);
        const mortar = 0.055 + cellHash(0, row, 1, rows, seed ^ 0x71) * 0.025;
        const edge = Math.min(bx, 1 - bx, by, 1 - by);
        const corner = (bx < 0.5 ? 0 : 1) + (by < 0.5 ? 0 : 2);
        const chipped = edge < mortar * 1.65 &&
          cellHash(brickX * 4 + corner, row * 4 + corner, 20, 32, seed ^ 0x6ab) > 0.42;
        const recess = edge < mortar || chipped ? 0 : 1;
        tone = 0.42 + broad * 0.46 + cellHash(brickX, row, 5, rows, seed ^ 0x19) * 0.14;
        height = broad * 0.22 + recess * (0.32 + broad * 0.18) - (1 - recess) * 0.16;
        wet = 0.62 - broad * 0.16;
        weathering = (1 - recess) * 0.25;
      } else if (pattern === 'wood') {
        const plank = Math.floor(vv * 5);
        const localV = vv * 5 % 1;
        const seam = 0.018 + cellHash(0, plank, 1, 5, seed ^ 0x33) * 0.027;
        const seamLine = Math.min(localV, 1 - localV) < seam;
        const buttJoint = cellHash(plank, 0, 5, 1, seed ^ 0x191);
        const buttSeam = Math.min(Math.abs(uu - buttJoint), 1 - Math.abs(uu - buttJoint)) < seam * 0.8;
        const grain = fractal(uu * 2 + warpX, vv, octaveSet, seed ^ 0x971);
        const knotX = cellHash(plank, 0, 5, 1, seed ^ 0x81) * 0.84 + 0.08;
        const knotY = cellHash(plank, 1, 5, 2, seed ^ 0x34) * 0.65 + 0.17;
        const knotU = Math.min(Math.abs(uu - knotX), 1 - Math.abs(uu - knotX));
        const knot = Math.exp(-(knotU ** 2 / 0.002 + (localV - knotY) ** 2 / 0.016));
        tone = 0.38 + grain * 0.5 + (cellHash(0, plank, 1, 5, seed ^ 0x152) - 0.5) * 0.2 - knot * 0.16;
        height = grain * 0.56 + knot * 0.1 - (seamLine || buttSeam ? 0.22 : 0);
        wet = 0.42 + broad * 0.22;
        weathering = knot * 0.18;
      } else if (pattern === 'stone') {
        const fields = stoneFields(uu, vv, seed, stoneOctaves);
        height = fields.height + broad * 0.16;
        tone = 0.32 + broad * 0.54 - fields.crack * 0.2 + (cellHash(Math.floor(uu * 7), Math.floor(vv * 6), 7, 6, seed ^ 0x2f) - 0.5) * 0.23;
        wet = 0.42 + broad * 0.18 + fields.joint * 0.3;
        weathering = fields.joint * (0.4 + accent * 0.35);
      } else if (pattern === 'bark') {
        const ridges = 1 - Math.abs(2 * fractal(uu * 2 + warpX * 1.8, vv, octaveSet, seed ^ 0x51) - 1);
        height = broad * 0.25 + ridges * 0.55;
        tone = 0.3 + broad * 0.4 + ridges * 0.28;
        wet = 0.72 - broad * 0.13;
        weathering = Math.max(0, fractal(uu * 2, vv * 2, warpA, seed ^ 0x8e) - 0.68) * weather;
      } else if (pattern === 'rust') {
        const corrosion = THREE.MathUtils.smoothstep(fractal(uu * 2, vv * 2, octaveSet, seed ^ 0x521) + broad * 0.24, 0.38, 0.72);
        const scratch = Math.abs(fractal(uu + warpX, vv * 4, warpB, seed ^ 0x61) - 0.5) < 0.012;
        height = broad * 0.16 + corrosion * 0.55 - (scratch ? 0.08 : 0);
        tone = 0.25 + broad * 0.2 + corrosion * 0.42;
        wet = 0.17 + corrosion * 0.72;
        weathering = corrosion;
      } else if (pattern === 'paint') {
        const peelNoise = fractal(uu * 2.4, vv * 2.8, octaveSet, seed ^ 0x6a3);
        const chips = THREE.MathUtils.smoothstep(peelNoise + (speckle + 0.5) * 0.12, 0.54, 0.72);
        const scratches = Math.abs(fractal(uu * 1.4 + warpX, vv * 6, warpB, seed ^ 0x72d) - 0.5) < 0.018;
        tone = 0.34 + broad * 0.48 - chips * 0.22 - Number(scratches) * 0.1;
        height = broad * 0.28 - chips * 0.19 - Number(scratches) * 0.08;
        wet = 0.18 + broad * 0.18;
        weathering = THREE.MathUtils.clamp(chips * 0.85 + Number(scratches) * 0.35, 0, 1);
      } else if (pattern === 'grass') {
        const blades = fractal(uu, vv * 2, octaveSet, seed ^ 0x2b4);
        const dirt = THREE.MathUtils.smoothstep(fractal(uu * 2, vv * 2, warpA, seed ^ 0x815), 0.57, 0.78);
        height = blades * 0.55 + broad * 0.2 - dirt * 0.2;
        tone = 0.28 + blades * 0.5 - dirt * 0.24;
        wet = 0.62 - dirt * 0.22;
        weathering = dirt * 0.55;
      } else {
        tone = broad * 0.72 + fractal(uu * 2, vv * 2, warpA, seed ^ 0xd19) * 0.28;
        height = broad;
        wet = 0.28 + broad * 0.4;
      }

      const cavity = Math.max(0, 0.5 - height) * 0.3;
      heights[i] = height;
      tones[i] = THREE.MathUtils.clamp(tone + speckle * 0.045 - cavity, 0, 1);
      wets[i] = THREE.MathUtils.clamp(wet, 0, 1);
      accents[i] = THREE.MathUtils.clamp(weathering * weather + speckle * accent * 0.08, 0, 1);
    }
  }

  const albedo = new Uint8ClampedArray(SIZE * SIZE * 4);
  const normal = new Uint8ClampedArray(SIZE * SIZE * 4);
  const roughness = new Uint8ClampedArray(SIZE * SIZE * 4);
  const sample = (x: number, y: number) => heights[wrap(y, SIZE) * SIZE + wrap(x, SIZE)];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const pixel = y * SIZE + x, i = pixel * 4;
      const tone = tones[pixel], wet = wets[pixel], weathered = accents[pixel];
      const nx = sample(x - 1, y) - sample(x + 1, y);
      const ny = sample(x, y - 1) - sample(x, y + 1);
      const length = Math.hypot(nx * bump, ny * bump, 1);
      normal[i] = (nx * bump / length * 0.5 + 0.5) * 255;
      normal[i + 1] = (ny * bump / length * 0.5 + 0.5) * 255;
      normal[i + 2] = (1 / length * 0.5 + 0.5) * 255;
      const damp = 1 - wet * 0.08;
      roughness[i] = roughness[i + 1] = roughness[i + 2] =
        THREE.MathUtils.clamp((rough * damp + weathered * 0.09) * 255, 0, 255);
      for (let channel = 0; channel < 3; channel++) {
        const slowDrift = (fractal(x / SIZE + channel * 0.13, y / SIZE + channel * 0.19, octaveSet, seed ^ (channel * 0x41)) - 0.5) * 14;
        const speckle = (hashInt(x, y, seed ^ (channel * 0x981)) - 0.5) * 9;
        const color = a[channel] * (1 - tone) + b[channel] * tone + slowDrift + speckle;
        const moss = pattern === 'stone' || pattern === 'bark' || pattern === 'grass';
        const rust = pattern === 'rust' || pattern === 'brick' || pattern === 'paint';
        const accentColor = moss
          ? [66, 79, 45][channel]
          : rust ? [112, 55, 33][channel] : [58, 49, 39][channel];
        const accentBlend = pattern === 'paint' ? weathered * 0.52 : weathered * 0.25;
        albedo[i + channel] = THREE.MathUtils.clamp(color * (1 - accentBlend) + accentColor * accentBlend, 0, 255);
      }
      albedo[i + 3] = normal[i + 3] = roughness[i + 3] = 255;
    }
  }
  return { width: SIZE, height: SIZE, albedo, normal, roughness };
}

function makeTexture(data: Uint8ClampedArray<ArrayBuffer>, repeat: number, srgb: boolean, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D context unavailable for procedural textures');
  context.putImageData(new ImageData(data, SIZE, SIZE), 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = anisotropy;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function pbr(
  dark: number,
  light: number,
  pattern: Pattern = 'rough',
  repeat = 1,
  rough = 0.9,
  bump = 3,
  options: PbrOptions = {},
): THREE.MeshStandardMaterial {
  const maps = generateMaps(dark, light, pattern, rough, bump, options);
  const anisotropy = options.anisotropy ?? 4;
  const material = new THREE.MeshStandardMaterial({
    map: makeTexture(maps.albedo, repeat, true, anisotropy),
    normalMap: makeTexture(maps.normal, repeat, false, anisotropy),
    roughnessMap: makeTexture(maps.roughness, repeat, false, anisotropy),
  });
  if (options.tileM !== undefined) material.userData.tileM = options.tileM;
  return material;
}

export function breakTiling(material: THREE.Material, scale = 0.035, strength = 0.13): void {
  const standard = material as THREE.MeshStandardMaterial;
  if (standard.userData.breakTiling) return;
  standard.userData.breakTiling = true;
  standard.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBreakWorldPosition;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBreakWorldPosition = worldPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
#include <common>
varying vec3 vBreakWorldPosition;
float breakHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float breakNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(breakHash(i), breakHash(i + vec3(1.0,0.0,0.0)), f.x),
                 mix(breakHash(i + vec3(0.0,1.0,0.0)), breakHash(i + vec3(1.0,1.0,0.0)), f.x), f.y),
             mix(mix(breakHash(i + vec3(0.0,0.0,1.0)), breakHash(i + vec3(1.0,0.0,1.0)), f.x),
                 mix(breakHash(i + vec3(0.0,1.0,1.0)), breakHash(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb *= 1.0 + (breakNoise(vBreakWorldPosition * ${scale.toFixed(5)}) - 0.5) * ${strength.toFixed(5)};`);
  };
  standard.customProgramCacheKey = () => `breakTiling:${scale}:${strength}`;
  standard.needsUpdate = true;
}
