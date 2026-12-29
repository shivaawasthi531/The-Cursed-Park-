import * as THREE from 'three';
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
}

const proximityListeners = new Set<(payload: EnemyProximityPayload) => void>();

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

  private state: EnemyState = 'patrol';
  private reason = 'initial patrol';
  private isEvilHour = false;
  private caught = false;

  private targetPosition: Vec3 | null = null;
  private lastKnownPosition: Vec3 | null = null;
  private lastSense: SenseSnapshot | null = null;

  private investigateWait = 0;
  private loseSightTimer = 0;
  private searchTimer = 0;
  private searchDuration: number = ENEMY_BRAIN_CONFIG.searchDurationSeconds;
  private searchAngle = 0;
  private repathTimer = 0;
  private stepTimer = 0;
  private currentSpeed: number = ENEMY_BRAIN_CONFIG.patrolSpeed;

  constructor(options: EnemyBrainOptions) {
    this.senses = options.senses;
    this.movement = options.movement;
    this.onStateChange = options.onStateChange;
    this.emitPlayerCaught = options.emitPlayerCaught ?? (() => emit('playerCaught', {}));

    this.senses.setEnemyPositionProvider(() => this.movement.getPosition());

    if (options.subscribeToEvents !== false) {
      on('hourChanged', ({ hour }) => this.setEvilHour(hour >= CONFIG.evilHour));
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

  reset(startPos?: Vec3, yaw = 0): void {
    this.caught = false;
    this.investigateWait = 0;
    this.loseSightTimer = 0;
    this.searchTimer = 0;
    this.repathTimer = 0;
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

    const pos = this.movement.getPosition();
    const yaw = this.movement.getYaw();
    const sense = this.senses.sense(pos, yaw, player, dt);
    this.lastSense = sense;

    // Catch check (only when not hidden and not inside a tunnel).
    if (!sense.playerHidden && !this.movement.isTraversingTunnel()) {
      const dist = Math.hypot(player.position.x - pos.x, player.position.z - pos.z);
      if (dist <= ENEMY_BRAIN_CONFIG.catchDistance) {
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
      }
    }

    switch (this.state) {
      case 'patrol': this.updatePatrol(dt, sense); break;
      case 'investigate': this.updateInvestigate(dt, sense); break;
      case 'search': this.updateSearch(dt, sense); break;
      case 'chase': this.updateChase(dt, player, sense); break;
    }

    // Emit enemy proximity & rhythmic footstep cue for audio.
    if (proximityListeners.size > 0) {
      const updatedPos = this.movement.getPosition();
      const distance = Math.hypot(player.position.x - updatedPos.x, player.position.z - updatedPos.z);
      let stepped = false;
      if (this.currentSpeed > 0.2 && !this.movement.isTraversingTunnel()) {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          stepped = true;
          this.stepTimer = this.state === 'chase' ? 0.34 : this.state === 'investigate' ? 0.5 : 0.72;
        }
      }
      const payload: EnemyProximityPayload = {
        distance,
        state: this.state,
        speed: this.currentSpeed,
        isEvilHour: this.isEvilHour,
        stepped,
      };
      for (const fn of proximityListeners) fn(payload);
    }
  }

  private updatePatrol(dt: number, sense: SenseSnapshot): void {
    if (sense.heardNoise) {
      const noise = this.senses.consumeNoise();
      if (noise) {
        this.lastKnownPosition = { ...noise.position };
        this.investigateWait = 0;
        this.transitionTo('investigate', `heard noise (${noise.perceivedLoudness.toFixed(2)})`, noise.position);
        return;
      }
    }
    this.currentSpeed = this.speedFor('patrol');
    if (this.movement.update(dt, this.currentSpeed).reachedEnd) {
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
    return this.isEvilHour ? base * ENEMY_BRAIN_CONFIG.evilHourSpeedMultiplier : base;
  }
}

/**
 * Drop-in replacement for M1's `createTestEnemy(scene)` inside `src/core/game.ts`.
 * Matches the exact `(dt: number, player: PlayerState) => void` tick signature.
 */
export function createEnemy(scene: THREE.Scene, physics?: RAPIER.World) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x262b26, roughness: 0.7 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x4fd1ff });
  const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.castShadow = true; g.add(p); return p;
  };
  part(new THREE.CapsuleGeometry(0.35, 0.9, 6, 12), skin, 0, 1, 0).rotation.x = 0.35;
  part(new THREE.SphereGeometry(0.26, 16, 12), skin, 0, 1.75, 0.35);
  for (const s of [-1, 1]) {
    part(new THREE.SphereGeometry(0.045, 8, 8), eyeMat, s * 0.1, 1.8, 0.58);
    part(new THREE.CylinderGeometry(0.07, 0.04, 1, 8), skin, s * 0.45, 0.9, 0.3).rotation.x = -0.5;
    part(new THREE.ConeGeometry(0.05, 0.3, 6), skin, s * 0.45, 0.4, 0.6).rotation.x = 2.4;
  }
  scene.add(g);

  const senses = new EnemySenses({ physics });
  const movement = new EnemyMovement({ physics, startPosition: { x: 0, y: 0, z: -30 } });
  const brain = new EnemyBrain({
    senses,
    movement,
    onStateChange: (_prev, next) => {
      eyeMat.color.setHex(
        next === 'chase' ? 0xff2820
        : next === 'investigate' ? 0xffb020
        : next === 'search' ? 0xb480ff
        : 0x4fd1ff,
      );
    },
  });

  const tick = (dt: number, player: PlayerState) => {
    brain.update(dt, player);
    const pos = movement.getPosition();
    g.position.set(pos.x, pos.y, pos.z);
    g.rotation.y = movement.getYaw();
    g.visible = !movement.isTraversingTunnel();
  };

  return Object.assign(tick, { brain, senses, movement, mesh: g });
}
