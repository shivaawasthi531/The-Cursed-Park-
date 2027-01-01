import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { modelUrl } from '../world/models';
import type RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../shared/config';
import { emit, on } from '../shared/events';
import type { PlayerState, Vec3 } from '../shared/types';
import { EnemyMovement } from './movement';
import { EnemySenses, type SenseSnapshot } from './senses';

export type EnemyState = 'patrol' | 'investigate' | 'search' | 'chase';

export interface EnemyProximityPayload {
  distance: number;
  state: EnemyState;
  speed: number;
  isEvilHour: boolean;
  stepped: boolean;
  position: Vec3;
}

const proximityListeners = new Set<(payload: EnemyProximityPayload) => void>();
const proximityByEnemy = new Map<string, EnemyProximityPayload>();
let nextEnemyId = 1;

/**
 * Subscribe to enemy proximity & footstep updates (decoupled from M1 code).
 * Used by `src/audio/sound.ts` for entity footsteps and nail-scraping cues.
 */
export function onEnemyProximity(fn: (payload: EnemyProximityPayload) => void): () => void {
  proximityListeners.add(fn);
  return () => { proximityListeners.delete(fn); };
}

export interface EnemyBrainOptions {
  senses: EnemySenses;
  movement: EnemyMovement;
  subscribeToEvents?: boolean;
  onStateChange?: (prev: EnemyState, next: EnemyState, reason: string) => void;
  emitPlayerCaught?: () => void;
  id?: string;
  speedMultiplier?: number;
}

/**
 * Speeds tuned directly against M1's `src/shared/config.ts`:
 * - Player crouch: 1.3, walk: 2.8, run: 5.4
 * - Normal chase (4.1) forces running/hiding; Evil hour chase (5.54) outpaces sprinting!
 */
export const ENEMY_BRAIN_CONFIG = {
  patrolSpeed: 1.8,
  investigateSpeed: 2.7,
  searchSpeed: 2.2,
  chaseSpeed: 4.1,
  evilHourSpeedMultiplier: 1.35,

  catchDistance: 1.35, // Enemy radius + player capsule radius (0.35)
  investigatePauseSeconds: 2.2,
  searchDurationSeconds: 7.0,
  hiddenSearchDurationSeconds: 4.5,
  loseSightGraceSeconds: 2.0,
  repathIntervalSeconds: 0.3,
  searchSweepRadius: 6.0,
} as const;

export function createStubPlayerState(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    position: overrides.position ? { ...overrides.position } : { x: CONFIG.spawn.x, y: 0, z: CONFIG.spawn.z },
    crouching: overrides.crouching ?? false,
    running: overrides.running ?? false,
    hidden: overrides.hidden ?? false,
  };
}

/**
 * Enemy AI state machine:
 *   Patrol -> Investigate (on playerNoise) -> Search (lost sight/sound)
 *   Any -> Chase (on sight) -> Search (lost sight / playerHidden) -> Patrol
 *
 * Emits `playerCaught` with `{}` when reaching an unhidden player's hitbox.
 */
export class EnemyBrain {
  private readonly senses: EnemySenses;
  private readonly movement: EnemyMovement;
  private readonly onStateChange?: (prev: EnemyState, next: EnemyState, reason: string) => void;
  private readonly emitPlayerCaught: () => void;
  private readonly proximityId: string;
  private readonly speedMultiplier: number;

  private state: EnemyState = 'patrol';
  private reason = 'initial patrol';
  private isEvilHour = false;
  private caught = false;

  private targetPosition: Vec3 | null = null;
  private lastKnownPosition: Vec3 | null = null;
  private lastSense: SenseSnapshot | null = null;

  private investigateWait = 0;
  private patrolInspectWait = 0;
  private patrolInspectTotal = 0;
  private patrolInspectBaseYaw = 0;
  private loseSightTimer = 0;
  private searchTimer = 0;
  private searchDuration: number = ENEMY_BRAIN_CONFIG.searchDurationSeconds;
  private searchAngle = 0;
  private repathTimer = 0;
  private stepTimer = 0;
  private currentSpeed: number = ENEMY_BRAIN_CONFIG.patrolSpeed;
  private movementMoodTimer = 2.5;
  private movementSurge = 0;
  private attentionPause = 0;
  private stareTimer = 9;
  private silentMoodTimer = 12;
  private silentApproach = 0;
  private tensionTimer = 0;
  private tensionBoost = 1;

  constructor(options: EnemyBrainOptions) {
    this.senses = options.senses;
    this.movement = options.movement;
    this.onStateChange = options.onStateChange;
    this.proximityId = options.id ?? `enemy-${nextEnemyId++}`;
    this.speedMultiplier = options.speedMultiplier ?? 1;
    this.emitPlayerCaught = options.emitPlayerCaught ?? (() => emit('playerCaught', { enemyId: this.proximityId }));

    this.senses.setEnemyPositionProvider(() => this.movement.getPosition());

    if (options.subscribeToEvents !== false) {
      on('hourChanged', ({ hour }) => this.setEvilHour(hour >= CONFIG.evilHour));
      on('playerNoise', ({ position, loudness }) => {
        if (this.caught || loudness < 1.0) return;
        this.tensionBoost = Math.min(1.45, Math.max(this.tensionBoost, 1 + (loudness - 0.85) * 0.45));
        this.tensionTimer = Math.max(this.tensionTimer, 12);
        if (this.state === 'patrol' || this.state === 'search') {
          this.lastKnownPosition = { ...position };
          this.investigateWait = 0;
          this.transitionTo('investigate', 'loud building noise', position);
        }
      });
    }

    const first = this.movement.getNextPatrolPoint();
    this.targetPosition = first;
    this.movement.setDestination(first, false);
  }

  getState(): EnemyState {
    return this.state;
  }

  getReason(): string {
    return this.reason;
  }

  getSpeed(): number {
    return this.currentSpeed;
  }

  isCaught(): boolean {
    return this.caught;
  }

  getLastSense(): SenseSnapshot | null {
    return this.lastSense;
  }

  setEvilHour(active: boolean): void {
    const changed = active !== this.isEvilHour;
    this.isEvilHour = active;
    this.senses.setEvilHour(active);
    this.movement.setTunnelsEnabled(active);
    if (changed && this.targetPosition) {
      this.movement.setDestination(this.targetPosition, active);
    }
  }

  alertTo(position: Vec3, reason = 'alarm'): void {
    if (this.caught) return;
    this.investigateWait = 0;
    this.transitionTo('investigate', reason, { ...position });
  }

  reset(startPos?: Vec3, yaw = 0): void {
    this.caught = false;
    this.investigateWait = 0;
    this.patrolInspectWait = 0;
    this.loseSightTimer = 0;
    this.searchTimer = 0;
    this.repathTimer = 0;
    this.attentionPause = 0;
    this.stareTimer = 8 + Math.random() * 8;
    this.silentApproach = 0;
    this.silentMoodTimer = 10 + Math.random() * 12;
    this.lastKnownPosition = null;
    this.lastSense = null;
    this.senses.reset();
    this.movement.resetPatrol();
    this.movement.setPose(startPos ?? this.movement.peekCurrentPatrolPoint(), yaw);
    const wp = this.movement.getNextPatrolPoint();
    this.transitionTo('patrol', 'reset', wp);
  }

  update(dt: number, player: PlayerState): void {
    if (dt <= 0 || this.caught) return;
    this.movementMoodTimer -= dt;
    if (this.movementMoodTimer <= 0) {
      this.movementSurge = Math.random() < (this.state === 'chase' ? 0.68 : 0.38) ? 0.35 + Math.random() * 0.85 : 0;
      this.movementMoodTimer = 1.8 + Math.random() * 5.5;
    }
    this.movementSurge = Math.max(0, this.movementSurge - dt);
    this.silentMoodTimer -= dt;
    if (this.silentMoodTimer <= 0) {
      this.silentApproach = 2.5 + Math.random() * 4.5;
      this.silentMoodTimer = 18 + Math.random() * 22;
    }
    this.silentApproach = Math.max(0, this.silentApproach - dt);
    if (this.tensionTimer > 0) {
      this.tensionTimer = Math.max(0, this.tensionTimer - dt);
      if (this.tensionTimer === 0) this.tensionBoost = 1;
    }

    const pos = this.movement.getPosition();
    const yaw = this.movement.getYaw();
    const sense = this.senses.sense(pos, yaw, player, dt);
    this.lastSense = sense;

    // Catch check (only when not hidden, not inside a tunnel, and not blocked by a solid wall).
    if (!sense.playerHidden && !this.movement.isTraversingTunnel()) {
      const dist = Math.hypot(player.position.x - pos.x, player.position.z - pos.z);
      if (dist <= ENEMY_BRAIN_CONFIG.catchDistance && !this.movement.isSegmentBlocked(pos, player.position)) {
        this.caught = true;
        this.currentSpeed = 0;
        this.emitPlayerCaught();
        return;
      }
    }

    // Highest priority: clear sight triggers chase immediately.
    if (sense.canSeePlayer) {
      this.lastKnownPosition = { ...player.position };
      this.loseSightTimer = 0;
      this.senses.consumeNoise();
      if (this.state !== 'chase') {
        this.transitionTo('chase', 'spotted player', player.position);
        this.attentionPause = 0.78 + Math.random() * 0.42;
      }
    }

    if (this.state === 'chase' && sense.canSeePlayer && this.attentionPause <= 0) {
      this.stareTimer -= dt;
      if (this.stareTimer <= 0) {
        this.attentionPause = 1.1 + Math.random() * 1.7;
        this.stareTimer = 9 + Math.random() * 14;
      }
    }

    if (this.attentionPause > 0) {
      this.attentionPause = Math.max(0, this.attentionPause - dt);
      this.currentSpeed = 0;
    } else {
      switch (this.state) {
        case 'patrol': this.updatePatrol(dt, sense); break;
        case 'investigate': this.updateInvestigate(dt, sense); break;
        case 'search': this.updateSearch(dt, sense); break;
        case 'chase': this.updateChase(dt, player, sense); break;
      }
    }

    // Emit enemy proximity & rhythmic footstep cue for audio.
    if (proximityListeners.size > 0) {
      const updatedPos = this.movement.getPosition();
      const distance = Math.hypot(player.position.x - updatedPos.x, player.position.z - updatedPos.z);
      let stepped = false;
      if (this.currentSpeed > 0.2 && !this.movement.isTraversingTunnel()) {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          stepped = this.silentApproach <= 0;
          this.stepTimer = this.state === 'chase' ? 0.34 : this.state === 'investigate' ? 0.5 : 0.72;
        }
      }
      const payload: EnemyProximityPayload = {
        distance,
        state: this.state,
        speed: this.currentSpeed,
        isEvilHour: this.isEvilHour,
        stepped,
        position: updatedPos,
      };
      proximityByEnemy.set(this.proximityId, payload);
      const closest = [...proximityByEnemy.values()].reduce((a, b) => a.distance <= b.distance ? a : b);
      for (const fn of proximityListeners) fn(closest);
    }
  }

  private updatePatrol(dt: number, sense: SenseSnapshot): void {
    if (sense.heardNoise) {
      const noise = this.senses.consumeNoise();
      if (noise) {
        this.patrolInspectWait = 0;
        this.lastKnownPosition = { ...noise.position };
        this.investigateWait = 0;
        this.transitionTo('investigate', `heard noise (${noise.perceivedLoudness.toFixed(2)})`, noise.position);
        return;
      }
    }
    // Room-check pause inside a house: sweep left & right scanning corners/wardrobe before leaving.
    if (this.patrolInspectWait > 0) {
      this.patrolInspectWait = Math.max(0, this.patrolInspectWait - dt);
      const elapsed = Math.max(0, this.patrolInspectTotal - this.patrolInspectWait);
      const sweep = Math.sin(elapsed * 1.65) * 1.15;
      this.movement.setYaw(this.patrolInspectBaseYaw + sweep);
      this.currentSpeed = 0;
      return;
    }
    this.currentSpeed = this.speedFor('patrol');
    const step = this.movement.update(dt, this.currentSpeed);
    if (step.reachedEnd) {
      if (step.inspectSeconds > 0 && !step.stuck) {
        this.patrolInspectTotal = step.inspectSeconds;
        this.patrolInspectWait = step.inspectSeconds;
        this.patrolInspectBaseYaw = this.movement.getYaw();
        this.currentSpeed = 0;
        return;
      }
      const wp = this.movement.getNextPatrolPoint();
      this.targetPosition = wp;
      this.movement.setDestination(wp, this.isEvilHour);
    }
  }

  private updateInvestigate(dt: number, sense: SenseSnapshot): void {
    if (sense.heardNoise) {
      const noise = this.senses.consumeNoise();
      if (noise) {
        this.lastKnownPosition = { ...noise.position };
        this.targetPosition = { ...noise.position };
        this.investigateWait = 0;
        this.movement.setDestination(noise.position, this.isEvilHour);
      }
    }
    this.currentSpeed = this.speedFor('investigate');
    if (this.movement.update(dt, this.currentSpeed).reachedEnd) {
      this.investigateWait += dt;
      // Scan left & right while investigating a room or noise source.
      this.movement.setYaw(this.movement.getYaw() + Math.sin(this.investigateWait * 2.2) * dt * 1.6);
      if (this.investigateWait >= ENEMY_BRAIN_CONFIG.investigatePauseSeconds) {
        this.beginSearch(this.lastKnownPosition ?? this.movement.getPosition(), 'noise empty', ENEMY_BRAIN_CONFIG.searchDurationSeconds);
      }
    }
  }

  private updateChase(dt: number, player: PlayerState, sense: SenseSnapshot): void {
    this.currentSpeed = this.speedFor('chase');

    if (sense.playerHidden) {
      this.beginSearch(this.lastKnownPosition ?? this.movement.getPosition(), 'player hidden', ENEMY_BRAIN_CONFIG.hiddenSearchDurationSeconds);
      return;
    }

    if (sense.canSeePlayer) {
      this.targetPosition = { ...player.position };
      this.lastKnownPosition = { ...player.position };
      this.loseSightTimer = 0;
      this.repathTimer -= dt;
      if (this.repathTimer <= 0) {
        this.repathTimer = ENEMY_BRAIN_CONFIG.repathIntervalSeconds;
        this.movement.setDestination(player.position, this.isEvilHour);
      }
    } else {
      this.loseSightTimer += dt;
      if (this.loseSightTimer >= ENEMY_BRAIN_CONFIG.loseSightGraceSeconds) {
        this.beginSearch(this.lastKnownPosition ?? this.movement.getPosition(), 'lost sight', ENEMY_BRAIN_CONFIG.searchDurationSeconds);
        return;
      }
    }
    this.movement.update(dt, this.currentSpeed);
  }

  private updateSearch(dt: number, sense: SenseSnapshot): void {
    if (sense.heardNoise) {
      const noise = this.senses.consumeNoise();
      if (noise) {
        this.lastKnownPosition = { ...noise.position };
        this.investigateWait = 0;
        this.transitionTo('investigate', 'heard noise while searching', noise.position);
        return;
      }
    }
    this.searchTimer += dt;
    if (this.searchTimer >= this.searchDuration) {
      this.lastKnownPosition = null;
      this.transitionTo('patrol', 'search exhausted', this.movement.getNextPatrolPoint());
      return;
    }
    this.currentSpeed = this.speedFor('search');
    if (this.movement.update(dt, this.currentSpeed).reachedEnd) {
      this.searchAngle += 2.2;
      const anchor = this.lastKnownPosition ?? this.movement.getPosition();
      const pt = this.movement.findSearchPointNear(anchor, ENEMY_BRAIN_CONFIG.searchSweepRadius, this.searchAngle);
      this.targetPosition = pt;
      this.movement.setDestination(pt, this.isEvilHour);
    }
  }

  private beginSearch(anchor: Vec3, reason: string, duration: number): void {
    this.searchTimer = 0;
    this.searchDuration = duration;
    const pos = this.movement.getPosition();
    this.searchAngle = Math.atan2(anchor.x - pos.x, anchor.z - pos.z);
    const firstSweep = this.movement.findSearchPointNear(anchor, 2.5, this.searchAngle);
    this.transitionTo('search', reason, firstSweep);
  }

  private transitionTo(next: EnemyState, reason: string, target: Vec3 | null): void {
    const prev = this.state;
    this.state = next;
    this.reason = reason;
    this.targetPosition = target ? { ...target } : null;
    this.repathTimer = 0;
    if (target) this.movement.setDestination(target, this.isEvilHour);
    if (prev !== next) this.onStateChange?.(prev, next, reason);
  }

  private speedFor(state: EnemyState): number {
    const base =
      state === 'patrol' ? ENEMY_BRAIN_CONFIG.patrolSpeed
      : state === 'investigate' ? ENEMY_BRAIN_CONFIG.investigateSpeed
      : state === 'search' ? ENEMY_BRAIN_CONFIG.searchSpeed
      : ENEMY_BRAIN_CONFIG.chaseSpeed;
    const hourScale = this.isEvilHour ? ENEMY_BRAIN_CONFIG.evilHourSpeedMultiplier : 1;
    const surgeScale = this.movementSurge > 0 ? (state === 'chase' ? 2.05 : 1.75) : 1;
    const visibilityScale = this.lastSense?.canSeePlayer ? 1 : 0.55;
    return base * hourScale * surgeScale * visibilityScale * this.speedMultiplier * this.tensionBoost;
  }
}

/**
 * Drop-in replacement for M1's `createTestEnemy(scene)` inside `src/core/game.ts`.
 * Matches the exact `(dt: number, player: PlayerState) => void` tick signature.
 */
export interface CreateEnemyOptions {
  id?: string;
  role?: 'entity' | 'guard';
  startPosition?: Vec3;
  patrolPoints?: Vec3[];
  canEnterHouse?: (houseIndex: number) => boolean;
  speedMultiplier?: number;
  sightRange?: number;
  visionConeDegrees?: number;
  hearingRangeMultiplier?: number;
}

export function createEnemy(scene: THREE.Scene, physics?: RAPIER.World, options: CreateEnemyOptions = {}) {
  const isGuard = options.role === 'guard';
  const g = new THREE.Group();
  const modelRoot = new THREE.Group();
  g.add(modelRoot);
  let modelMixer: THREE.AnimationMixer | null = null;
  let modelAction: THREE.AnimationAction | null = null;
  let walkAction: THREE.AnimationAction | null = null;
  let runBlend = 0;
  let modelRootBone: THREE.Object3D | null = null;
  const modelRootRestPosition = new THREE.Vector3();
  const modelLoader = new GLTFLoader();
  if (!isGuard) modelLoader.load(
    modelUrl('entity'),
    (gltf) => {
      modelRoot.add(gltf.scene);
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = box.getSize(new THREE.Vector3());
      const height = Math.max(size.y, 0.001);
      const scale = 1.82 / height;
      gltf.scene.scale.setScalar(scale);
      gltf.scene.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(gltf.scene);
      const center = scaledBox.getCenter(new THREE.Vector3());
      gltf.scene.position.set(-center.x, -scaledBox.min.y, -center.z);
      gltf.scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      if (gltf.animations.length > 0) {
        modelMixer = new THREE.AnimationMixer(gltf.scene);
        const runClip = gltf.animations[0].clone();
        runClip.tracks = runClip.tracks.filter((track) =>
          !(track.name.includes('Hips') && track.name.endsWith('.position'))
        );
        modelAction = modelMixer.clipAction(runClip);
        modelAction.play();
        const walkClip = THREE.AnimationClip.findByName(gltf.animations, 'Walk');
        if (walkClip) {
          walkAction = modelMixer.clipAction(walkClip);
          walkAction.play();
        }
      }
      modelRootBone = gltf.scene.getObjectByName('Hips') ?? null;
      if (modelRootBone) modelRootRestPosition.copy(modelRootBone.position);
    },
    undefined,
    (error) => console.error('[enemy] Failed to load GLB model:', error),
  );
  // Fine procedural surface variation keeps the close silhouette from reading as clean toy plastic.
  const skinCanvas = document.createElement('canvas'); skinCanvas.width = 256; skinCanvas.height = 256;
  const skinCtx = skinCanvas.getContext('2d')!; skinCtx.fillStyle = '#b8b0a7'; skinCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i += 1) {
    const shade = Math.random() < 0.53 ? 32 : -26;
    skinCtx.fillStyle = `rgba(${shade > 0 ? '72,48,51' : '235,227,211'},${0.025 + Math.random() * 0.09})`;
    skinCtx.beginPath(); skinCtx.ellipse(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 7, 1 + Math.random() * 4, Math.random() * Math.PI, 0, Math.PI * 2); skinCtx.fill();
  }
  const skinTexture = new THREE.CanvasTexture(skinCanvas); skinTexture.colorSpace = THREE.SRGBColorSpace;
  const skinDetailCanvas = document.createElement('canvas'); skinDetailCanvas.width = skinDetailCanvas.height = 256;
  const skinDetailCtx = skinDetailCanvas.getContext('2d')!; skinDetailCtx.fillStyle = '#b8b8b8'; skinDetailCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i += 1) {
    const value = 105 + Math.random() * 105;
    skinDetailCtx.fillStyle = `rgba(${value},${value},${value},${0.06 + Math.random() * 0.12})`;
    skinDetailCtx.beginPath(); skinDetailCtx.ellipse(Math.random() * 256, Math.random() * 256, 0.5 + Math.random() * 2.8, 0.5 + Math.random() * 2.2, Math.random() * Math.PI, 0, Math.PI * 2); skinDetailCtx.fill();
  }
  const skinDetail = new THREE.CanvasTexture(skinDetailCanvas);
  skinDetail.colorSpace = THREE.NoColorSpace;
  const clothCanvas = document.createElement('canvas'); clothCanvas.width = 128; clothCanvas.height = 256;
  const clothCtx = clothCanvas.getContext('2d')!; clothCtx.fillStyle = '#101114'; clothCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 30; i += 1) { clothCtx.strokeStyle = `rgba(120,118,114,${0.025 + Math.random() * 0.06})`; clothCtx.lineWidth = 1 + Math.random() * 3; clothCtx.beginPath(); clothCtx.moveTo(Math.random() * 128, 0); clothCtx.bezierCurveTo(Math.random() * 128, 70, Math.random() * 128, 170, Math.random() * 128, 256); clothCtx.stroke(); }
  for (let i = 0; i < 70; i += 1) {
    clothCtx.fillStyle = `rgba(${i % 3 === 0 ? '0,0,0' : '105,101,98'},${0.08 + Math.random() * 0.12})`;
    clothCtx.beginPath(); clothCtx.ellipse(Math.random() * 128, Math.random() * 256, 1 + Math.random() * 5, 1 + Math.random() * 13, Math.random() * 0.4, 0, Math.PI * 2); clothCtx.fill();
  }
  const clothTexture = new THREE.CanvasTexture(clothCanvas); clothTexture.colorSpace = THREE.SRGBColorSpace;
  const clothDetailCanvas = document.createElement('canvas'); clothDetailCanvas.width = 128; clothDetailCanvas.height = 256;
  const clothDetailCtx = clothDetailCanvas.getContext('2d')!; clothDetailCtx.fillStyle = '#d8d8d8'; clothDetailCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 55; i += 1) {
    const shade = 100 + Math.random() * 110;
    clothDetailCtx.strokeStyle = `rgba(${shade},${shade},${shade},${0.12 + Math.random() * 0.22})`;
    clothDetailCtx.lineWidth = 1 + Math.random() * 2.8; clothDetailCtx.beginPath();
    const x = Math.random() * 128; clothDetailCtx.moveTo(x, 0); clothDetailCtx.bezierCurveTo(x + 8, 80, x - 7, 170, x + (Math.random() - 0.5) * 18, 256); clothDetailCtx.stroke();
  }
  const clothDetail = new THREE.CanvasTexture(clothDetailCanvas); clothDetail.colorSpace = THREE.NoColorSpace;
  const hairCanvas = document.createElement('canvas'); hairCanvas.width = 128; hairCanvas.height = 256;
  const hairCtx = hairCanvas.getContext('2d')!; hairCtx.fillStyle = '#08090c'; hairCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 48; i += 1) {
    const tone = 16 + Math.random() * 28; hairCtx.strokeStyle = `rgba(${tone},${tone},${tone + 3},${0.12 + Math.random() * 0.28})`;
    hairCtx.lineWidth = 0.5 + Math.random() * 1.8; hairCtx.beginPath(); const x = Math.random() * 128;
    hairCtx.moveTo(x, 0); hairCtx.bezierCurveTo(x - 9, 85, x + 8, 170, x + (Math.random() - 0.5) * 15, 256); hairCtx.stroke();
  }
  const hairTexture = new THREE.CanvasTexture(hairCanvas); hairTexture.colorSpace = THREE.SRGBColorSpace;
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xd0c7bd, map: skinTexture, bumpMap: skinDetail, bumpScale: 0.024, roughnessMap: skinDetail, roughness: 0.82, metalness: 0, clearcoat: 0.14, clearcoatRoughness: 0.36, emissive: 0x101114, emissiveIntensity: 0.24 });
  const bruise = new THREE.MeshStandardMaterial({ color: 0x46383a, roughness: 1 });
  const dress = new THREE.MeshPhysicalMaterial({ color: isGuard ? 0x172333 : 0xaaa9ad, map: clothTexture, bumpMap: clothDetail, bumpScale: 0.052, roughnessMap: clothDetail, roughness: 0.8, clearcoat: 0.22, clearcoatRoughness: 0.3 });
  const hair = new THREE.MeshPhysicalMaterial({ color: 0x111216, map: hairTexture, roughness: 0.74, metalness: 0, clearcoat: 0.1, clearcoatRoughness: 0.44 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 0.62, emissive: 0x120404, emissiveIntensity: 0.2 });
  const root = new THREE.Group(); g.add(root);
  root.visible = isGuard;
  const torso = new THREE.Group(); torso.position.y = 1.28; root.add(torso);
  const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.castShadow = true; p.receiveShadow = true; parent.add(p); return p;
  };
  // Continuous flared gown and shoulder mass give her a human outline instead of stacked primitives.
  const gownProfile = [new THREE.Vector2(0.52, 0), new THREE.Vector2(0.49, 0.08), new THREE.Vector2(0.42, 0.22), new THREE.Vector2(0.34, 0.48), new THREE.Vector2(0.29, 0.76), new THREE.Vector2(0.3, 0.98), new THREE.Vector2(0.2, 1.12), new THREE.Vector2(0.16, 1.18)];
  const gown = part(root, isGuard ? new THREE.CylinderGeometry(0.32, 0.38, 1.2, 12) : new THREE.LatheGeometry(gownProfile, 40), dress, 0, isGuard ? 0.64 : 0.02, 0);
  if (!isGuard) gown.scale.z = 0.72;
  part(torso, new THREE.SphereGeometry(0.3, 24, 18), dress, 0, 0.02, 0).scale.set(1.22, 1.05, 0.82);
  // Soft shoulder-to-throat transition; keep the neck short and broad enough to read as human.
  part(torso, new THREE.SphereGeometry(0.16, 20, 14), skin, 0, 0.38, 0.035).scale.set(1.28, 0.72, 0.88);
  const neck = new THREE.Group(); neck.position.set(0.025, 0.43, 0.01); torso.add(neck);
  part(neck, new THREE.SphereGeometry(0.145, 20, 16), skin, 0, 0.075, 0).scale.set(0.96, 1.45, 0.9);
  const head = new THREE.Group(); head.position.set(0.015, 0.235, 0.035); neck.add(head);
  if (isGuard) {
    const cap = part(head, new THREE.CylinderGeometry(0.19, 0.22, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0x101a27, roughness: 0.8 }), 0, 0.29, 0);
    cap.rotation.x = -0.08;
    part(head, new THREE.BoxGeometry(0.34, 0.035, 0.2), new THREE.MeshStandardMaterial({ color: 0x101a27 }), 0, 0.23, 0.17);
  }
  part(head, new THREE.SphereGeometry(0.225, 32, 24), skin, 0, 0.02, 0.025).scale.set(0.99, 1.34, 0.9);
  // Hollow, asymmetrical sockets and a long, sunken nose catch just enough ambient light.
  for (const s of [-1, 1]) {
    const socketY = s < 0 ? 0.069 : 0.038;
    const socket = part(head, new THREE.SphereGeometry(s < 0 ? 0.082 : 0.07, 14, 12), bruise, s * 0.09, socketY, 0.194);
    socket.scale.set(s < 0 ? 1.2 : 0.98, s < 0 ? 1.34 : 1.18, 0.32);
    const eye = part(head, new THREE.SphereGeometry(0.017, 8, 8), eyeMat, s * 0.09, socketY, 0.207);
    eye.scale.set(s < 0 ? 0.72 : 1, 1, 0.8);
    part(head, new THREE.SphereGeometry(0.055, 8, 8), bruise, s * 0.17, -0.045, 0.16).scale.set(1.3, 0.45, 0.5);
  }
  part(head, new THREE.SphereGeometry(0.043, 12, 10), skin, 0, -0.025, 0.205).scale.set(0.7, 1.8, 1.1);
  // A narrow, unevenly dropped mouth line avoids a smile-like expression.
  const mouth = part(head, new THREE.SphereGeometry(0.035, 14, 10), eyeMat, 0.012, -0.145, 0.184);
  mouth.scale.set(0.48, 1.65, 0.34); mouth.rotation.z = -0.16;
  for (const s of [-1, 1]) {
    const stain = part(head, new THREE.SphereGeometry(0.035, 10, 8), bruise, s * 0.105, -0.018, 0.184);
    stain.scale.set(0.52, 1.8, 0.25); stain.rotation.z = s * -0.2;
  }
  // Irregular clumps frame the face; tapered locks extend below the shoulders.
  const hairCap = part(head, new THREE.SphereGeometry(0.245, 14, 10), hair, 0, 0.11, -0.005); hairCap.scale.set(1.12, 0.9, 1.04);
  const hairLocks: THREE.Mesh[] = [];
  for (let i = 0; i < 13; i += 1) {
    const side = i % 2 ? 1 : -1;
    const x = side * (0.12 + (i % 4) * 0.035);
    const y = 0.06 - Math.floor(i / 4) * 0.13;
    const length = 0.48 + (i % 4) * 0.12;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x * 0.65, 0.2, -0.015),
      new THREE.Vector3(x, y + 0.11, 0.07 + (i % 2) * 0.07),
      new THREE.Vector3(x + side * (0.035 + (i % 3) * 0.02), y - length * 0.2, 0.11),
      new THREE.Vector3(x + side * (0.1 + (i % 2) * 0.04), y - length * 0.58, 0.02),
      new THREE.Vector3(x + side * 0.04, y - length, -0.04),
    ]);
    const lock = part(head, new THREE.TubeGeometry(curve, 12, 0.026 + (i % 3) * 0.006, 7, false), hair, 0, 0, 0);
    lock.castShadow = true; hairLocks.push(lock);
  }
  // Fine front strands intermittently veil the sockets and mouth.
  for (const [x, lean, length] of [[-0.045, -0.08, 0.46], [0.055, 0.12, 0.55], [0.13, 0.2, 0.39], [-0.015, -0.16, 0.37]] as const) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x * 0.5, 0.22, 0.11), new THREE.Vector3(x, 0.12, 0.21),
      new THREE.Vector3(x + lean * 0.35, -0.07, 0.235), new THREE.Vector3(x + lean, -length, 0.13),
    ]);
    const bang = part(head, new THREE.TubeGeometry(curve, 12, Math.abs(lean) > 0.15 ? 0.023 : 0.02, 7, false), hair, 0, 0, 0);
    hairLocks.push(bang);
  }
  const arms: THREE.Group[] = [];
  const fingers: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.25, s < 0 ? 0.33 : 0.24, 0); torso.add(arm); arms.push(arm);
    const upper = part(arm, new THREE.CapsuleGeometry(0.073, 0.6, 8, 12), dress, s * 0.08, -0.35, 0); upper.rotation.z = s * -0.2;
    const elbow = new THREE.Group(); elbow.position.set(s * 0.18, -0.66, 0.015); arm.add(elbow);
    const forearm = part(elbow, new THREE.CapsuleGeometry(0.049, 0.56, 8, 12), skin, s * 0.035, -0.32, 0.015); forearm.rotation.z = s * 0.12;
    const hand = part(elbow, new THREE.SphereGeometry(0.075, 12, 10), skin, s * 0.06, -0.67, 0.04); hand.scale.set(0.7, 1.5, 0.6);
    for (let f = 0; f < 4; f += 1) {
      const finger = new THREE.Group(); finger.position.set(s * (0.01 + f * 0.035), -0.76, 0.065); elbow.add(finger); fingers.push(finger);
      const length = 0.31 + (f % 2) * 0.07;
      const proximal = part(finger, new THREE.CapsuleGeometry(0.012, length * 0.58, 3, 6), skin, 0, -length * 0.28, 0);
      proximal.rotation.z = s * (-0.08 + f * 0.07);
      const tip = part(finger, new THREE.CapsuleGeometry(0.009, length * 0.35, 3, 6), skin, 0, -length * 0.67, 0.004);
      tip.rotation.z = s * (0.08 - f * 0.055);
    }
  }
  // One arm reaches toward the player while the other hangs too low and slack.
  arms[0].rotation.x = -0.52; arms[0].rotation.z = 0.32;
  arms[1].rotation.z = -0.24;
  scene.add(g);
  // Keep the existing entity readable through distant-scene fog and dark park lighting.
  g.frustumCulled = false;

  if (isGuard) {
    const handLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8), new THREE.MeshStandardMaterial({ color: 0x282a2b, metalness: 0.7, roughness: 0.3 }));
    handLamp.position.set(0.48, 0.74, 0.14); handLamp.rotation.x = Math.PI / 2; g.add(handLamp);
    const beamTarget = new THREE.Object3D(); beamTarget.position.set(0.48, 0.74, 9); g.add(beamTarget);
    const beam = new THREE.SpotLight(0xc9dcff, 24, 22, THREE.MathUtils.degToRad(24), 0.6, 1.6);
    beam.position.set(0.48, 0.74, 0.2); beam.target = beamTarget; beam.castShadow = false; g.add(beam);
  }
  const senses = new EnemySenses({
    physics,
    sightRange: options.sightRange,
    evilHourSightRange: options.sightRange ? options.sightRange * 1.25 : undefined,
    visionConeDegrees: options.visionConeDegrees,
    hearingRangeMultiplier: options.hearingRangeMultiplier,
  });
  const movement = new EnemyMovement({
    physics,
    startPosition: options.startPosition ?? { x: 0, y: 0, z: -30 },
    patrolPoints: options.patrolPoints,
    canEnterHouse: options.canEnterHouse,
  });
  const brain = new EnemyBrain({
    senses,
    movement,
    id: options.id,
    speedMultiplier: options.speedMultiplier,
    onStateChange: (_prev, next) => {
      eyeMat.color.setHex(0x080505);
      eyeMat.emissive.setHex(next === 'chase' ? 0x260705 : next === 'investigate' ? 0x130707 : 0x080606);
    },
  });

  let elapsed = 0;
  let twitchAt = 1.2;
  let twitch = 0;
  let turnAt = 3.5;
  let lookAmount = 0;
  let lookSign = 0;
  let lastSeen = false;
  let noticeDelay = 0;
  let noticeYaw = 0;
  let bodyCatchup = 0;
  let stareCooldown = 5 + Math.random() * 8;
  let stareRemaining = 0;
  let headDipAt = 8 + Math.random() * 9;
  let headDipAge = 0;
  let headDipDuration = 2.2;
  let headDipActive = false;
  let leanAt = 3 + Math.random() * 5;
  let leanTarget = 0;
  let lean = 0;
  let hairPhase = Math.random() * Math.PI * 2;
  let hauntCooldown = 22 + Math.random() * 16;
  let hauntHidden = false;
  let hauntRevealTimer = 0;
  const gownPosition = gown.geometry.getAttribute('position') as THREE.BufferAttribute;
  const gownBase = new Float32Array(gownPosition.array as ArrayLike<number>);
  const tick = (dt: number, player: PlayerState) => {
    brain.update(dt, player);
    let pos = movement.getPosition();
    elapsed += dt;
    if (!headDipActive && elapsed >= headDipAt) {
      headDipActive = true;
      headDipAge = 0;
      headDipDuration = 1.8 + Math.random() * 1.5;
    }
    if (headDipActive) {
      headDipAge += dt;
      if (headDipAge >= headDipDuration) {
        headDipActive = false;
        headDipAt = elapsed + 10 + Math.random() * 17;
      }
    }
    if (elapsed >= leanAt) {
      leanTarget = Math.random() < 0.52 ? 0.08 + Math.random() * 0.1 : 0;
      leanAt = elapsed + 3.2 + Math.random() * 7.5;
    }
    lean = THREE.MathUtils.damp(lean, leanTarget, 1.3, dt);
    const initialSense = brain.getLastSense();
    hauntCooldown -= dt;
    if (hauntHidden) {
      hauntRevealTimer -= dt;
      if (hauntRevealTimer <= 0) hauntHidden = false;
    } else if (hauntCooldown <= 0 && brain.getState() !== 'chase' && !movement.isTraversingTunnel() && !initialSense?.canSeePlayer) {
      const oldDistance = Math.hypot(player.position.x - pos.x, player.position.z - pos.z);
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 9 + Math.random() * 7;
        const candidate = { x: player.position.x + Math.cos(angle) * radius, y: 0, z: player.position.z + Math.sin(angle) * radius };
        const newDistance = Math.hypot(player.position.x - candidate.x, player.position.z - candidate.z);
        if (newDistance < oldDistance + 4 || !movement.isWalkable(candidate)) continue;
        const towardPlayer = Math.atan2(player.position.x - candidate.x, player.position.z - candidate.z);
        movement.setPose(candidate, towardPlayer);
        pos = candidate;
        hauntHidden = true;
        hauntRevealTimer = 0.22 + Math.random() * 0.16;
        hauntCooldown = 25 + Math.random() * 28;
        break;
      }
      if (hauntCooldown <= 0) hauntCooldown = 8 + Math.random() * 10;
    }
    const speed = brain.getSpeed();
    const walking = speed > 0.15 && !movement.isTraversingTunnel();
    const sense = brain.getLastSense();
    const seesPlayer = Boolean(sense?.canSeePlayer && !sense.playerHidden);
    if (modelAction) modelAction.timeScale = seesPlayer ? 1 : 0.45;
    if (walkAction && modelAction) {
      runBlend = THREE.MathUtils.damp(runBlend, seesPlayer ? 1 : 0, 8, dt);
      modelAction.timeScale = 1;
      modelAction.setEffectiveWeight(runBlend);
      walkAction.setEffectiveWeight(1 - runBlend);
    }
    modelMixer?.update(dt);
    if (modelRootBone) modelRootBone.position.copy(modelRootRestPosition);
    const baseYaw = movement.getYaw();
    if (seesPlayer && !lastSeen) {
      noticeDelay = 1.25 + Math.random() * 0.55;
      noticeYaw = baseYaw;
      bodyCatchup = 0;
    }
    lastSeen = seesPlayer;
    if (noticeDelay > 0) noticeDelay = Math.max(0, noticeDelay - dt);
    else if (bodyCatchup < 1 && seesPlayer) bodyCatchup = Math.min(1, bodyCatchup + dt / 0.9);
    else if (!seesPlayer) bodyCatchup = Math.min(1, bodyCatchup + dt * 1.8);
    let bodyOffset = 0;
    if (noticeDelay > 0) {
      bodyOffset = THREE.MathUtils.euclideanModulo(noticeYaw - baseYaw + Math.PI, Math.PI * 2) - Math.PI;
    } else if (bodyCatchup < 1 && seesPlayer) {
      const heldOffset = THREE.MathUtils.euclideanModulo(noticeYaw - baseYaw + Math.PI, Math.PI * 2) - Math.PI;
      bodyOffset = heldOffset * (1 - THREE.MathUtils.smoothstep(bodyCatchup, 0, 1));
    }
    stareCooldown -= dt;
    if (stareRemaining > 0) stareRemaining = Math.max(0, stareRemaining - dt);
    else if (seesPlayer && speed < 0.2 && stareCooldown <= 0) {
      stareRemaining = 1.6 + Math.random() * 2.8;
      stareCooldown = 8 + Math.random() * 13;
    }
    const heldStill = stareRemaining > 0;
    const headDipT = headDipActive ? THREE.MathUtils.clamp(headDipAge / headDipDuration, 0, 1) : 0;
    const headDip = headDipT < 0.34
      ? THREE.MathUtils.smoothstep(headDipT, 0, 0.34)
      : headDipT < 0.61 ? 1 : 1 - THREE.MathUtils.smoothstep(headDipT, 0.61, 1);
    const gaitRate = brain.getState() === 'chase' ? 8.2 : 2.65 + Math.min(speed, 3) * 0.22;
    const gait = walking ? elapsed * gaitRate : elapsed * 0.72;
    // Irregular stop/start surges make travel cadence unpredictable without changing pathfinding.
    const burst = brain.getState() === 'chase' && Math.sin(elapsed * 1.37 + 1.2) > 0.78 ? 1 : 0;
    root.position.y = heldStill ? 0 : walking ? Math.abs(Math.sin(gait)) * (burst ? 0.04 : 0.018) : Math.sin(elapsed * 0.8) * 0.008;
    root.rotation.y = bodyOffset;
    root.rotation.z = heldStill ? 0 : Math.sin(gait * 0.48) * (walking ? 0.04 : 0.015) + Math.sin(elapsed * 0.31) * 0.022;
    torso.rotation.x = heldStill ? 0 : 0.075 + lean + (walking ? Math.sin(gait) * 0.055 : Math.sin(elapsed * 0.67) * 0.024) + headDip * 0.045;
    torso.rotation.z = heldStill ? 0 : Math.sin(elapsed * 0.47 + 0.7) * 0.026 + twitch * 0.08;
    arms[0].rotation.x = heldStill ? -0.5 : -0.5 + (walking ? Math.sin(gait + 1.4) * 0.1 : Math.sin(elapsed * 0.91) * 0.025);
    arms[1].rotation.x = heldStill ? 0 : walking ? Math.sin(gait + 4.1) * 0.12 : Math.sin(elapsed * 0.73 + 2) * 0.032;
    arms[0].rotation.z = heldStill ? 0.32 : 0.32 + Math.sin(elapsed * 0.43) * 0.035;
    arms[1].rotation.z = heldStill ? -0.24 : -0.24 + Math.sin(elapsed * 0.37 + 1) * 0.04;
    for (let i = 0; i < fingers.length; i += 1) {
      const pulse = heldStill ? 0 : Math.max(0, Math.sin(elapsed * (0.55 + i * 0.11) + i * 1.9) - 0.9);
      fingers[i].rotation.x = pulse * (i % 2 ? 1.2 : -0.8);
      fingers[i].rotation.z = heldStill ? 0 : Math.sin(elapsed * 0.38 + i * 1.7) * 0.035;
    }
    if (elapsed >= twitchAt) {
      twitch = (Math.random() - 0.5) * 0.5;
      twitchAt = elapsed + 1.4 + Math.random() * 4.2;
    }
    twitch *= Math.exp(-dt * 8);
    neck.rotation.z = heldStill ? -0.07 : -0.07 + Math.sin(elapsed * 0.42) * 0.045 + twitch * 0.72;
    neck.rotation.x = heldStill ? 0 : Math.sin(elapsed * 0.29) * 0.04;
    if (elapsed >= turnAt) {
      turnAt = elapsed + 4 + Math.random() * 7;
      const dx = player.position.x - pos.x;
      const dz = player.position.z - pos.z;
      const relative = THREE.MathUtils.euclideanModulo(Math.atan2(dx, dz) - movement.getYaw() + Math.PI, Math.PI * 2) - Math.PI;
      lookSign = Math.abs(relative) < 0.08 ? (Math.random() < 0.5 ? -1 : 1) : THREE.MathUtils.clamp(relative, -0.95, 0.95);
      lookAmount = 0.85;
    }
    lookAmount = seesPlayer ? THREE.MathUtils.damp(lookAmount, 1, noticeDelay > 0 ? 2.8 : 1.6, dt) : Math.max(0, lookAmount - dt * 0.33);
    if (seesPlayer) {
      const dx = player.position.x - pos.x; const dz = player.position.z - pos.z;
      lookSign = THREE.MathUtils.euclideanModulo(Math.atan2(dx, dz) - baseYaw + Math.PI, Math.PI * 2) - Math.PI;
    }
    head.rotation.y = lookSign * lookAmount + (heldStill ? 0 : Math.sin(elapsed * 0.6) * 0.035);
    const slowTilt = heldStill ? 0 : Math.sin(elapsed * 0.17 + hairPhase) * 0.19;
    head.rotation.x = heldStill ? 0 : headDip * 0.48 + Math.sin(elapsed * 0.21 + hairPhase) * 0.025;
    head.rotation.z = slowTilt + (heldStill ? 0 : Math.sin(elapsed * 0.33) * 0.04 + twitch * 0.35);
    for (let i = 0; i < hairLocks.length; i += 1) {
      hairLocks[i].rotation.x = heldStill ? 0 : Math.sin(elapsed * (0.48 + i * 0.013) + hairPhase + i) * 0.07;
      hairLocks[i].rotation.z = heldStill ? 0 : Math.sin(elapsed * 0.31 + i * 0.8 + hairPhase) * 0.045;
    }
    // Animate only the gown's radial profile for a faint, irregular fabric settle.
    for (let i = 0; i < gownPosition.count; i += 1) {
      const x = gownBase[i * 3]; const y = gownBase[i * 3 + 1]; const z = gownBase[i * 3 + 2];
      const wave = heldStill ? 0 : Math.sin(elapsed * 1.1 + y * 4.2 + Math.atan2(z, x) * 2 + hairPhase) * 0.006;
      gownPosition.setXYZ(i, x + x * wave, y, z + z * wave);
    }
    gownPosition.needsUpdate = true; gown.geometry.computeVertexNormals();
    g.position.set(pos.x, pos.y, pos.z);
    g.rotation.y = movement.getYaw();
    g.visible = !movement.isTraversingTunnel() && !hauntHidden;
  };

  return Object.assign(tick, { brain, senses, movement, mesh: g });
}
