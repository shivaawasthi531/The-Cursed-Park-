import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { emit, on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { pbr } from './textures';
import { modelUrl } from './models';
import { RIDE_POSITIONS } from '../shared/config';
export { RIDE_POSITIONS } from '../shared/config';

export interface NoiseDampeningZone {
  id: string;
  center: Vec3;
  radius: number;
  /** Loudness multiplier inside this zone (e.g. 0.25 masks footsteps). */
  multiplier: number;
}

export interface EnemyReveal {
  position: Vec3;
  distance: number;
  compass: string;
}

export interface RidesOptions {
  /** Start powered for isolated testing (default: false until controlRoom emits `power`). */
  initiallyPowered?: boolean;
  /** Subscribe to `puzzleSolved` (`reward: 'power'`) on shared event bus (default: true). */
  subscribeToEvents?: boolean;
  /** Optional emitter override for headless testing. */
  emitNoise?: (position: Vec3, loudness: number) => void;
  /** Optional callback whenever Ferris wheel reveals enemy area. */
  onEnemyRevealed?: (reveal: EnemyReveal) => void;
  /** Optional callback whenever swings startle. */
  onSwingsStartle?: (position: Vec3) => void;
}

function compassDirection(from: Vec3, to: Vec3): string {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const ns = dz < -4 ? 'North' : dz > 4 ? 'South' : '';
  const ew = dx > 4 ? 'East' : dx < -4 ? 'West' : '';
  return [ns, ew].filter(Boolean).join('-') || 'Nearby';
}

/**
 * Pure Rides state & mechanics controller:
 * - Carousel: exposes a `noiseDampening` zone that masks footstep noise when powered.
 * - Ferris wheel: starts turning at 3 a.m.; riding reveals the enemy within range.
 * - Toy train: fast east-west traversal route that emits loud `playerNoise` events.
 * - Swings: startle jolt triggered by proximity or random timer for atmosphere.
 */
export class RidesController {
  private powered: boolean;
  private readonly emitNoise: (position: Vec3, loudness: number) => void;
  private readonly onEnemyRevealed?: (reveal: EnemyReveal) => void;
  private readonly onSwingsStartle?: (position: Vec3) => void;

  // Carousel
  carouselAngle = 0;
  readonly noiseDampeningZones: NoiseDampeningZone[] = [
    {
      id: 'carousel-music',
      center: { x: RIDE_POSITIONS.carousel.x, y: 0, z: RIDE_POSITIONS.carousel.z },
      radius: RIDE_POSITIONS.carousel.radius,
      multiplier: 0.25,
    },
  ];

  // Ferris wheel
  ferrisAngle = 0;
  private ferrisStarted = false;
  private ridingFerris = false;
  private lastReveal: EnemyReveal | null = null;

  // Toy train
  private trainT = 0; // 0 = west station, 1 = east station
  private trainDir = 1;
  private trainRunning = false;
  private trainNoiseTimer = 0;

  // Swings
  swingAngle = 0;
  private swingEnergy = 0;
  private swingTimer = 7.0;
  private swingCooldown = 0;

  constructor(options: RidesOptions = {}) {
    this.powered = options.initiallyPowered ?? false;
    this.emitNoise = options.emitNoise ?? ((position, loudness) => emit('playerNoise', { position, loudness }));
    this.onEnemyRevealed = options.onEnemyRevealed;
    this.onSwingsStartle = options.onSwingsStartle;

    on('hourChanged', ({ hour }) => {
      if (hour >= 3) this.ferrisStarted = true;
    });

    if (options.subscribeToEvents !== false) {
      on('puzzleSolved', ({ reward }) => {
        if (reward === 'power') this.setPowered(true);
      });
    }
  }

  isPowered(): boolean {
    return this.powered;
  }

  setPowered(active: boolean): void {
    this.powered = active;
  }

  isRidingFerris(): boolean {
    return this.ridingFerris;
  }

  getLastEnemyReveal(): EnemyReveal | null {
    return this.lastReveal;
  }

  getFerrisSeatPosition(): Vec3 {
    const cx = RIDE_POSITIONS.ferris.x;
    const cz = RIDE_POSITIONS.ferris.z;
    const centerY = 6.6;
    const radius = 5.2;
    return {
      x: cx + 2.2,
      y: centerY - Math.cos(this.ferrisAngle) * radius,
      z: cz + Math.sin(this.ferrisAngle) * radius,
    };
  }

  isTrainRunning(): boolean {
    return this.trainRunning;
  }

  getTrainPosition(): Vec3 {
    const w = RIDE_POSITIONS.trainWest;
    const e = RIDE_POSITIONS.trainEast;
    return {
      x: w.x + (e.x - w.x) * this.trainT,
      y: 0.6,
      z: w.z,
    };
  }

  /** True if `pos` is inside an active carousel music dampening zone. */
  isInNoiseDampeningZone(pos: Vec3): boolean {
    if (!this.powered) return false;
    return this.noiseDampeningZones.some(
      z => Math.hypot(pos.x - z.center.x, pos.z - z.center.z) <= z.radius,
    );
  }

  /**
   * Returns loudness multiplier for player/audio code to apply (0.25 inside carousel
   * music zone when powered, 1.0 everywhere else).
   */
  getNoiseMultiplier(pos: Vec3): number {
    if (!this.powered) return 1.0;
    for (const z of this.noiseDampeningZones) {
      if (Math.hypot(pos.x - z.center.x, pos.z - z.center.z) <= z.radius) {
        return z.multiplier;
      }
    }
    return 1.0;
  }

  /** Toggle riding the Ferris wheel (gated behind Control Room power). */
  toggleFerrisRide(): boolean {
    if (!this.powered) return false;
    this.ridingFerris = !this.ridingFerris;
    if (!this.ridingFerris) this.lastReveal = null;
    return this.ridingFerris;
  }

  /** Start the noisy toy train crossing West <-> East. */
  startTrain(): boolean {
    if (!this.powered || this.trainRunning) return false;
    this.trainDir = this.trainT < 0.5 ? 1 : -1;
    this.trainRunning = true;
    this.trainNoiseTimer = 0;
    this.emitNoise(this.getTrainPosition(), 0.95);
    return true;
  }

  /** Trigger a sudden atmospheric swing jolt. */
  triggerSwingsStartle(): void {
    this.swingEnergy = 1.0;
    this.swingCooldown = 9.0;
    console.log('[audio stub] Rusty swing chains screech!');
    this.onSwingsStartle?.({ x: RIDE_POSITIONS.swings.x, y: 2.0, z: RIDE_POSITIONS.swings.z });
  }

  update(dt: number, playerPos?: Vec3, enemyPos?: Vec3): void {
    if (dt <= 0) return;

    if (this.ferrisStarted || this.powered || this.ridingFerris) {
      this.ferrisAngle += dt * (this.ridingFerris ? 0.45 : 0.28);
    }
    if (!this.powered) return;

    // Carousel spins smoothly while powered.
    this.carouselAngle += dt * 0.65;

    // Riding reveals the enemy area.
    if (this.ridingFerris && enemyPos) {
      const origin = { x: RIDE_POSITIONS.ferris.x, y: 0, z: RIDE_POSITIONS.ferris.z };
      const dist = Math.hypot(enemyPos.x - origin.x, enemyPos.z - origin.z);
      if (dist <= RIDE_POSITIONS.ferris.revealRadius) {
        const reveal: EnemyReveal = {
          position: { ...enemyPos },
          distance: dist,
          compass: compassDirection(origin, enemyPos),
        };
        this.lastReveal = reveal;
        this.onEnemyRevealed?.(reveal);
      }
    }

    // Toy train runs fast across park and emits periodic noise events.
    if (this.trainRunning) {
      this.trainT += this.trainDir * dt * 0.22; // ~4.5s across 52m!
      this.trainNoiseTimer += dt;
      if (this.trainNoiseTimer >= 0.9) {
        this.trainNoiseTimer = 0;
        this.emitNoise(this.getTrainPosition(), 0.95);
      }
      if (this.trainT >= 1) {
        this.trainT = 1;
        this.trainRunning = false;
      } else if (this.trainT <= 0) {
        this.trainT = 0;
        this.trainRunning = false;
      }
    }

    // Swings startle on proximity or random timer.
    if (this.swingCooldown > 0) this.swingCooldown -= dt;
    this.swingTimer -= dt;
    const nearSwings =
      playerPos !== undefined &&
      Math.hypot(playerPos.x - RIDE_POSITIONS.swings.x, playerPos.z - RIDE_POSITIONS.swings.z) <
        RIDE_POSITIONS.swings.triggerRadius;

    if ((nearSwings || this.swingTimer <= 0) && this.swingCooldown <= 0) {
      this.swingTimer = 10 + Math.random() * 14;
      this.triggerSwingsStartle();
    }

    if (this.swingEnergy > 0.01) {
      this.swingEnergy = Math.max(0, this.swingEnergy - dt * 0.28);
      this.swingAngle = Math.sin(performance.now() * 0.008) * this.swingEnergy * 0.85;
    } else {
      this.swingAngle *= 0.92;
    }
  }
}

/**
 * 3D Park Rides wrapper compatible with M1's `(p: Vec3, use: boolean) => string` loop.
 */
export function createRides(scene: THREE.Scene, options: RidesOptions = {}) {
  const controller = new RidesController(options);
  const rideWood = pbr(0x21160f, 0x60422d, 'wood', 2, 0.96, 2.4, { seed: 211, weather: 0.72, tileM: 1.2 });
  const peelingPaint = pbr(0x29221b, 0x716c5f, 'paint', 2, 0.94, 2.2, { seed: 317, weather: 0.86, accent: 0.8, tileM: 1.1 });
  const rustedMetal = pbr(0x181817, 0x64402b, 'rust', 2, 0.94, 2.8, { seed: 419, weather: 0.88, tileM: 1.1 });
  rustedMetal.metalness = 0.34;
  const fadedBlue = peelingPaint.clone(); fadedBlue.color.setHex(0x363e4a);
  const frameMat = rustedMetal;

  // 1. Carousel (West-North plaza)
  const carousel = new THREE.Group();
  carousel.position.set(RIDE_POSITIONS.carousel.x, 0, RIDE_POSITIONS.carousel.z);
  scene.add(carousel);
  new GLTFLoader().load(modelUrl('merry_go_round'), gltf => {
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    model.scale.setScalar(Math.min(7.5 / Math.max(size.x, size.z, 0.001), 4.5 / Math.max(size.y, 0.001)));
    model.updateMatrixWorld(true);
    bounds.setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -bounds.min.y, -center.z);
    model.traverse(object => {
      if (object instanceof THREE.Mesh) object.castShadow = object.receiveShadow = true;
    });
    carousel.add(model);
  }, undefined, error => console.error('[rides] Failed to load carousel model:', error));

  // 2. Ferris Wheel (East-North plaza)
  const ferrisBase = new THREE.Group();
  ferrisBase.position.set(RIDE_POSITIONS.ferris.x, 0, RIDE_POSITIONS.ferris.z);
  scene.add(ferrisBase);
  const ferrisLight = new THREE.PointLight(0xffd082, 0, 26, 1.4);
  ferrisLight.position.set(0, 7.2, 2.5);
  ferrisBase.add(ferrisLight);
  let wheelGroup: THREE.Group | null = null;
  let wheelAxis: 'x' | 'z' = 'z';
  let wheelHubLocal = new THREE.Vector3(0, 6.6, 0);
  let wheelRadius = 5.2;
  let ferrisRequested = false;
  const loadFerris = () => {
    if (ferrisRequested) return;
    ferrisRequested = true;
    new GLTFLoader().load(
    modelUrl('pripyat_ferris_wheel'),
    gltf => {
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      const modelBounds = new THREE.Box3().setFromObject(model);
      const modelSize = modelBounds.getSize(new THREE.Vector3());
      const scale = 12.4 / Math.max(modelSize.y, 0.001);
      model.scale.setScalar(scale);
      model.updateMatrixWorld(true);
      modelBounds.setFromObject(model);
      const modelCenter = modelBounds.getCenter(new THREE.Vector3());
      model.position.set(-modelCenter.x, -modelBounds.min.y, -modelCenter.z);
      model.updateMatrixWorld(true);

      const sceneRoot = model.getObjectByName('GLTF_SceneRootNode');
      if (!sceneRoot) {
        console.error('[rides] Ferris wheel model is missing its scene root');
        return;
      }

      // The GLB lists its 10 fixed support pieces before the rotating wheel assembly.
      let rotatingParts = sceneRoot.children.slice(10);
      if (rotatingParts.length === 0) {
        rotatingParts = sceneRoot.children.filter(child => {
          const b = new THREE.Box3().setFromObject(child);
          const s = b.getSize(new THREE.Vector3());
          return b.min.y > 0.5 && Math.max(s.x, s.y, s.z) > 0.5;
        });
      }
      const rotatingBounds = new THREE.Box3();
      for (const part of rotatingParts) {
        rotatingBounds.union(new THREE.Box3().setFromObject(part));
      }
      const rotSize = rotatingBounds.getSize(new THREE.Vector3());
      wheelAxis = rotSize.x < rotSize.z ? 'x' : 'z';
      wheelRadius = Math.max(2.5, Math.min(rotSize.y, Math.max(rotSize.x, rotSize.z)) * 0.44);
      const hubWorld = rotatingBounds.getCenter(new THREE.Vector3());
      wheelGroup = new THREE.Group();
      wheelGroup.position.copy(model.worldToLocal(hubWorld));
      model.add(wheelGroup);
      model.updateMatrixWorld(true);
      for (const part of rotatingParts) wheelGroup.attach(part);

      model.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      ferrisBase.add(model);
      ferrisBase.updateMatrixWorld(true);
      wheelHubLocal.copy(ferrisBase.worldToLocal(wheelGroup.getWorldPosition(new THREE.Vector3())));
      wheelGroup.rotation[wheelAxis] = -controller.ferrisAngle;
    },
    undefined,
    error => console.error('[rides] Failed to load Ferris wheel model:', error),
    );
  };

  // 3. Toy Train (East-West rails across z = 4)
  const trackLen = RIDE_POSITIONS.trainEast.x - RIDE_POSITIONS.trainWest.x;
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(trackLen, 0.08, 1.1),
    rustedMetal,
  );
  track.position.set(0, 0.04, RIDE_POSITIONS.trainWest.z);
  scene.add(track);

  const trainMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.1, 1.1),
    fadedBlue,
  );
  trainMesh.position.set(RIDE_POSITIONS.trainWest.x, 0.6, RIDE_POSITIONS.trainWest.z);
  scene.add(trainMesh);

  // 4. Swings (East-South plaza)
  const swingGroup = new THREE.Group();
  swingGroup.position.set(RIDE_POSITIONS.swings.x, 0, RIDE_POSITIONS.swings.z);
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 0.16), frameMat);
  topBar.position.y = 3.2;
  swingGroup.add(topBar);
  for (const s of [-1.8, 1.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8), frameMat);
    post.position.set(s, 1.6, 0);
    swingGroup.add(post);
  }
  const swingPivot = new THREE.Group();
  swingPivot.position.set(0, 3.15, 0);
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.1, 0.45),
    rideWood,
  );
  seat.position.y = -2.2;
  swingPivot.add(seat);
  swingGroup.add(swingPivot);
  scene.add(swingGroup);

  const interact = (p: Vec3, use: boolean): string => {
    const nearFerris = Math.hypot(RIDE_POSITIONS.ferris.x - p.x, RIDE_POSITIONS.ferris.z - p.z) < 5.5;
    const nearCarousel = Math.hypot(RIDE_POSITIONS.carousel.x - p.x, RIDE_POSITIONS.carousel.z - p.z) < 5.5;
    const nearTrainW = Math.hypot(RIDE_POSITIONS.trainWest.x - p.x, RIDE_POSITIONS.trainWest.z - p.z) < 3.0;
    const nearTrainE = Math.hypot(RIDE_POSITIONS.trainEast.x - p.x, RIDE_POSITIONS.trainEast.z - p.z) < 3.0;

    if (!controller.isPowered()) {
      if (nearFerris || nearCarousel || nearTrainW || nearTrainE) {
        return 'Ride has no power — restore the Control Room first';
      }
      return '';
    }

    if (nearFerris) {
      if (use) controller.toggleFerrisRide();
      if (controller.isRidingFerris()) {
        const rev = controller.getLastEnemyReveal();
        return rev
          ? `Ferris view: Enemy spotted ${rev.compass} (~${Math.round(rev.distance)}m) — Press E to exit`
          : 'Ferris view: Scanning park... — Press E to exit';
      }
      return 'Press E to ride Ferris wheel (reveals enemy area)';
    }

    if (nearTrainW || nearTrainE) {
      if (use) controller.startTrain();
      return controller.isTrainRunning()
        ? 'Toy train running! (LOUD noise!)'
        : 'Press E to start toy train (fast travel, loud noise)';
    }

    if (nearCarousel) {
      return 'Carousel music masks your footsteps here';
    }

    return '';
  };

  const update = (dt: number, playerPos?: Vec3, enemyPos?: Vec3): void => {
    if (playerPos && Math.hypot(playerPos.x - RIDE_POSITIONS.ferris.x, playerPos.z - RIDE_POSITIONS.ferris.z) < 70) loadFerris();
    controller.update(dt, playerPos, enemyPos);
    carousel.rotation.y = controller.carouselAngle;
    if (wheelGroup) {
      // Clockwise rotation around the auto-detected wheel axle (x or z).
      wheelGroup.rotation[wheelAxis] = -controller.ferrisAngle;
    }
    ferrisLight.intensity = controller.isPowered() ? 18 : 0;
    const tp = controller.getTrainPosition();
    trainMesh.position.set(tp.x, tp.y, tp.z);
    swingPivot.rotation.x = controller.swingAngle;
  };

  const getSeatWorld = (): Vec3 => {
    const a = -controller.ferrisAngle;
    const base = {
      x: RIDE_POSITIONS.ferris.x + wheelHubLocal.x,
      y: wheelHubLocal.y,
      z: RIDE_POSITIONS.ferris.z + wheelHubLocal.z,
    };
    if (wheelAxis === 'x') {
      return {
        x: base.x + 1.8,
        y: base.y - Math.cos(a) * wheelRadius,
        z: base.z + Math.sin(a) * wheelRadius,
      };
    }
    return {
      x: base.x + Math.sin(a) * wheelRadius,
      y: base.y - Math.cos(a) * wheelRadius,
      z: base.z + 1.8,
    };
  };

  return Object.assign(interact, { update, controller, getSeatWorld });
}
