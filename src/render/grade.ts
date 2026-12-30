import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG } from '../shared/config';
import { on } from '../shared/events';

export const GRADE = {
  lift: new THREE.Vector3(0.004, 0.003, 0.009),
  gamma: new THREE.Vector3(1.02, 1.015, 0.99),
  gain: new THREE.Vector3(0.99, 0.992, 1.01),
  shadowTint: new THREE.Vector3(-0.012, 0.001, 0.018),
  highlightTint: new THREE.Vector3(0.014, 0.007, -0.003),
  baseSaturation: 0.92,
  dangerSaturationLoss: 0.17,
  vignette: 0.22,
  dangerVignette: 0.32,
  chromaticAberration: 0.0012,
  dangerAberration: 0.0028,
  grain: 0.012,
  dangerRange: 15,
  smoothing: 2.8,
  midSaturationLoss: 0.14,
  shadowDangerWeight: 0.2,
  shadowLumaLow: 0.12,
  shadowLumaHigh: 0.56,
  highlightLumaLow: 0.48,
  highlightLumaHigh: 0.9,
  sCurve: 0.13,
  sicklyTint: new THREE.Vector3(0.02, 0.012, -0.025),
  blackLift: new THREE.Vector3(0.0025, 0.0021, 0.0032),
  vignetteInner: 0.2,
  vignetteOuter: 0.92,
  dangerVignetteTightening: 0.22,
  dangerGrain: 0.006,
  grainLumaBase: 0.35,
  grainLumaScale: 0.75,
} as const;

const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uDanger: { value: 0 },
    uHour: { value: 0 },
    uLift: { value: GRADE.lift.clone() },
    uGamma: { value: GRADE.gamma.clone() },
    uGain: { value: GRADE.gain.clone() },
    uShadowTint: { value: GRADE.shadowTint.clone() },
    uHighlightTint: { value: GRADE.highlightTint.clone() },
    uSicklyTint: { value: GRADE.sicklyTint.clone() },
    uBlackLift: { value: GRADE.blackLift.clone() },
    uBaseSaturation: { value: GRADE.baseSaturation },
    uDangerSaturationLoss: { value: GRADE.dangerSaturationLoss },
    uVignette: { value: GRADE.vignette },
    uDangerVignette: { value: GRADE.dangerVignette },
    uAberration: { value: GRADE.chromaticAberration },
    uDangerAberration: { value: GRADE.dangerAberration },
    uGrain: { value: GRADE.grain },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uDanger;
    uniform float uHour;
    uniform vec3 uLift;
    uniform vec3 uGamma;
    uniform vec3 uGain;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform vec3 uSicklyTint;
    uniform vec3 uBlackLift;
    uniform float uBaseSaturation;
    uniform float uDangerSaturationLoss;
    uniform float uVignette;
    uniform float uDangerVignette;
    uniform float uAberration;
    uniform float uDangerAberration;
    uniform float uGrain;
    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    vec3 gradeColor(vec3 source, float luma) {
      vec3 c = pow(max((source + uLift) * uGain, vec3(0.0001)), 1.0 / uGamma);
      float shadow = 1.0 - smoothstep(${GRADE.shadowLumaLow}, ${GRADE.shadowLumaHigh}, luma);
      float highlight = smoothstep(${GRADE.highlightLumaLow}, ${GRADE.highlightLumaHigh}, luma);
      vec3 nightBlue = uShadowTint;
      vec3 sicklyTone = uShadowTint + uSicklyTint;
      c += mix(nightBlue, sicklyTone, uHour) * shadow;
      c += uHighlightTint * highlight;
      float saturation = mix(uBaseSaturation, uBaseSaturation - ${GRADE.midSaturationLoss}, shadow * (${1 - GRADE.shadowDangerWeight} + uDanger * ${GRADE.shadowDangerWeight}));
      saturation -= uDanger * uDangerSaturationLoss;
      float gray = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(gray), c, max(0.5, saturation));
      c += (c * (1.0 - c) * (c - 0.5)) * ${GRADE.sCurve};
      c += uBlackLift;
      return clamp(c, 0.0, 1.0);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      vec2 aspectPoint = centered * vec2(uResolution.x / uResolution.y, 1.0);
      float radius = length(aspectPoint);
      vec2 radial = normalize(centered + vec2(0.00001));
      float edgeWeight = smoothstep(0.18, 0.78, radius);
      float aberration = (uAberration + uDanger * uDangerAberration) * edgeWeight;
      float wavering = sin(vUv.y * 31.0 + uTime * 2.7) * cos(vUv.x * 17.0 - uTime * 1.8);
      vec2 distortedUv = clamp(vUv + radial * wavering * uDanger * 0.00065 * edgeWeight, vec2(0.001), vec2(0.999));
      vec3 source;
      source.r = texture2D(tDiffuse, distortedUv + radial * aberration).r;
      source.g = texture2D(tDiffuse, distortedUv).g;
      source.b = texture2D(tDiffuse, distortedUv - radial * aberration).b;
      float luma = dot(source, vec3(0.2126, 0.7152, 0.0722));
      vec3 c = gradeColor(source, luma);
      float vignetteAmount = uVignette + uDanger * uDangerVignette;
      float vignette = 1.0 - smoothstep(${GRADE.vignetteInner}, ${GRADE.vignetteOuter} - uDanger * ${GRADE.dangerVignetteTightening}, radius);
      c *= 1.0 - vignetteAmount * (1.0 - vignette);

      vec2 grainCell = floor(gl_FragCoord.xy * 0.5);
      float frame = floor(uTime * 24.0);
      float grainA = hash21(grainCell + vec2(frame, frame * 1.73));
      float grainB = hash21(grainCell + vec2(frame * 2.17 + 71.0, frame + 13.0));
      float grain = (grainA + grainB - 1.0) * (uGrain + uDanger * ${GRADE.dangerGrain});
      c += grain * (${GRADE.grainLumaBase} + luma * ${GRADE.grainLumaScale});
      float ditherA = hash21(floor(gl_FragCoord.xy) + frame);
      float ditherB = hash21(floor(gl_FragCoord.xy) + frame + 19.0);
      c += (ditherA - ditherB) / 255.0;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `,
};

export interface GradeEffect {
  render(dt: number): void;
  resize(): void;
  setDanger(value: number): void;
  dispose(): void;
}

export function createGrade(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): GradeEffect {
  renderer.info.autoReset = false;
  let composer: EffectComposer | null = null;
  let gradePass: ShaderPass | null = null;
  let target: THREE.WebGLRenderTarget | null = null;
  let time = 0;
  let danger = 0;
  let dangerTarget = 0;
  let hour = 0;
  let hourTarget = 0;

  try {
    if (renderer.capabilities.isWebGL2) {
      target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, {
        type: THREE.HalfFloatType,
        depthBuffer: true,
        stencilBuffer: false,
      });
      target.samples = 4;
    }
    composer = new EffectComposer(renderer, target ?? undefined);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth, innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new OutputPass());
    gradePass = new ShaderPass(GRADE_SHADER);
    composer.addPass(gradePass);
  } catch (error) {
    console.warn('Post-processing unavailable; rendering without color grade', error);
    composer?.dispose();
    gradePass?.dispose();
    target?.dispose();
    composer = null;
    gradePass = null;
    target = null;
  }

  on('hourChanged', ({ hour: newHour }) => { hourTarget = newHour >= CONFIG.evilHour ? 1 : 0; });

  return {
    render(dt: number): void {
      time += dt;
      danger = THREE.MathUtils.damp(danger, dangerTarget, GRADE.smoothing, dt);
      hour = THREE.MathUtils.damp(hour, hourTarget, GRADE.smoothing * 0.45, dt);
      if (gradePass) {
        gradePass.uniforms.uResolution.value.set(innerWidth, innerHeight);
        gradePass.uniforms.uTime.value = Math.floor(time * 24) / 24;
        gradePass.uniforms.uDanger.value = danger;
        gradePass.uniforms.uHour.value = hour;
        composer!.render(dt);
      } else {
        renderer.render(scene, camera);
      }
    },
    resize(): void {
      if (!composer) return;
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(innerWidth, innerHeight);
    },
    setDanger(value: number): void {
      dangerTarget = THREE.MathUtils.clamp(value, 0, 1);
    },
    dispose(): void {
      composer?.dispose();
      gradePass?.dispose();
      target?.dispose();
    },
  };
}
