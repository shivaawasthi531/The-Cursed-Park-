import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../shared/config';
import { on } from '../shared/events';
import type { PlayerState, Vec3 } from '../shared/types';

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface PerceivedNoise {
  position: Vec3;
  loudness: number;
  perceivedLoudness: number;
  distance: number;
  ageSeconds: number;
}

export interface SenseSnapshot {
  canSeePlayer: boolean;
  sightDistance: number | null;
  playerHidden: boolean;
  heardNoise: PerceivedNoise | null;
  isEvilHour: boolean;
  effectiveSightRange: number;
  effectiveHearingRange: number;
  effectiveHearingThreshold: number;
}

export interface EnemySensesOptions {
  /** Optional Rapier world for real 3D line-of-sight raycasts. */
  physics?: RAPIER.World;
  /** Optional AABB obstacles fallback (useful for tests without Rapier). */
  obstacles?: ObstacleBox[];
  /** Optional custom LOS callback (return true if unobstructed). */
  lineOfSightCheck?: (from: Vec3, to: Vec3) => boolean;
  /** Live enemy position getter so noise events never use stale coords. */
  getEnemyPosition?: () => Vec3;
  sightRange?: number;
  evilHourSightRange?: number;
  visionConeDegrees?: number;
  hearingRangeMultiplier?: number;
  /** Subscribe to the shared event bus (default: true). */
  subscribeToEvents?: boolean;
}

export const ENEMY_SENSE_CONFIG = {
  // With CONFIG.fog at 0.022, the entity sees landmarks clearly and players at a fair mid-range.
  sightRange: 24,
  evilHourSightRange: 30,
  visionConeDegrees: 95,
  proximitySightRange: 2.4,
  enemyEyeHeight: 1.75,

  // Hearing tuned against M1 player/controller.ts loudness values:
  // crouch = 0.1, walk = 0.4, run = 1.0
  hearingBaseRange: 14,
  evilHourHearingMultiplier: 1.6, // 22.4m at 3:00 a.m.+
  hearingThreshold: 0.22,
  evilHourHearingThreshold: 0.09,
  noiseMemorySeconds: 1.5,
} as const;

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function segmentIntersectsBoxXZ(
  ax: number, az: number, bx: number, bz: number, box: ObstacleBox,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (ax < box.minX || ax > box.maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ax) * inv;
    let t2 = (box.maxX - ax) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-8) {
    if (az < box.minZ || az > box.maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - az) * inv;
    let t2 = (box.maxZ - az) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return true;
}

/**
 * Enemy Sensory System tuned to M1's exact event bus & PlayerState contracts:
 * - Listens to `playerNoise` ({ position, loudness })
 * - Listens to `playerHidden` ({ hidden })
 * - Listens to `hourChanged` ({ hour }) -> evil hour sharpens hearing at 3:00 a.m.+
 */
export class EnemySenses {
  private physics?: RAPIER.World;
  private obstacles: ObstacleBox[];
  private lineOfSightCheck?: (from: Vec3, to: Vec3) => boolean;
  private getEnemyPosition?: () => Vec3;
  private sightRange: number;
  private evilHourSightRange: number;
  private visionConeDegrees: number;
  private hearingRangeMultiplier: number;

  private enemyPosition: Vec3 = { x: 0, y: 0, z: 0 };
  private isEvilHour = false;
  private hiddenByEvent: boolean | null = null;
  private pendingNoise: PerceivedNoise | null = null;

  constructor(options: EnemySensesOptions = {}) {
    this.physics = options.physics;
    this.obstacles = options.obstacles ?? [];
    this.lineOfSightCheck = options.lineOfSightCheck;
    this.getEnemyPosition = options.getEnemyPosition;
    this.sightRange = options.sightRange ?? ENEMY_SENSE_CONFIG.sightRange;
    this.evilHourSightRange = options.evilHourSightRange ?? ENEMY_SENSE_CONFIG.evilHourSightRange;
    this.visionConeDegrees = options.visionConeDegrees ?? ENEMY_SENSE_CONFIG.visionConeDegrees;
    this.hearingRangeMultiplier = options.hearingRangeMultiplier ?? 1;

    if (options.subscribeToEvents !== false) {
      on('playerNoise', ({ position, loudness }) => this.handleNoise(position, loudness));
      on('playerHidden', ({ hidden }) => this.handleHidden(hidden));
      on('hourChanged', ({ hour }) => this.setEvilHour(hour >= CONFIG.evilHour));
    }
  }

  setEnemyPositionProvider(getter: () => Vec3): void {
    this.getEnemyPosition = getter;
  }

  setEvilHour(active: boolean): void {
    this.isEvilHour = active;
  }

  getEvilHour(): boolean {
    return this.isEvilHour;
  }

  reset(): void {
    this.pendingNoise = null;
    this.hiddenByEvent = null;
  }

  getEffectiveHearingRange(): number {
    return this.isEvilHour
      ? ENEMY_SENSE_CONFIG.hearingBaseRange * ENEMY_SENSE_CONFIG.evilHourHearingMultiplier * this.hearingRangeMultiplier
      : ENEMY_SENSE_CONFIG.hearingBaseRange * this.hearingRangeMultiplier;
  }

  getEffectiveHearingThreshold(): number {
    return this.isEvilHour
      ? ENEMY_SENSE_CONFIG.evilHourHearingThreshold
      : ENEMY_SENSE_CONFIG.hearingThreshold;
  }

  getEffectiveSightRange(): number {
    return this.isEvilHour
      ? this.evilHourSightRange
      : this.sightRange;
  }

  handleNoise(position: Vec3, loudness: number): boolean {
    const enemyPos = this.getEnemyPosition ? this.getEnemyPosition() : this.enemyPosition;
    const distance = Math.hypot(position.x - enemyPos.x, position.z - enemyPos.z);
    const range = this.getEffectiveHearingRange();
    const threshold = this.getEffectiveHearingThreshold();
    const falloff = Math.max(0, 1 - distance / range);
    const perceivedLoudness = loudness * falloff;

    if (distance > range || perceivedLoudness < threshold) {
      return false;
    }

    if (
      !this.pendingNoise ||
      perceivedLoudness >= this.pendingNoise.perceivedLoudness ||
      this.pendingNoise.ageSeconds > 0.5
    ) {
      this.pendingNoise = {
        position: { x: position.x, y: position.y, z: position.z },
        loudness,
        perceivedLoudness,
        distance,
        ageSeconds: 0,
      };
    }
    return true;
  }

  handleHidden(hidden: boolean): void {
    this.hiddenByEvent = hidden;
  }

  isPlayerHidden(player: PlayerState): boolean {
    if (this.hiddenByEvent !== null) {
      return this.hiddenByEvent || player.hidden;
    }
    return player.hidden;
  }

  hasLineOfSight(from: Vec3, to: Vec3, playerCrouching: boolean): boolean {
    const playerEyeY = playerCrouching ? CONFIG.eyeCrouch : CONFIG.eyeStand;
    const enemyEye: Vec3 = { x: from.x, y: from.y + ENEMY_SENSE_CONFIG.enemyEyeHeight, z: from.z };
    const playerEye: Vec3 = { x: to.x, y: playerEyeY, z: to.z };

    if (this.lineOfSightCheck) {
      return this.lineOfSightCheck(enemyEye, playerEye);
    }

    if (this.physics) {
      const dx = playerEye.x - enemyEye.x;
      const dy = playerEye.y - enemyEye.y;
      const dz = playerEye.z - enemyEye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1e-4) return true;
      const ray = new RAPIER.Ray(
        enemyEye,
        { x: dx / dist, y: dy / dist, z: dz / dist },
      );
      // Stop slightly short of player capsule center so we don't self-occlude on player.
      const hit = this.physics.castRay(
        ray,
        Math.max(0.1, dist - 0.55),
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        collider => {
          const parent = collider.parent();
          return parent === null || parent.isFixed();
        },
      );
      return hit === null;
    }

    const minEye = Math.min(enemyEye.y, playerEye.y);
    for (const box of this.obstacles) {
      if (box.height < minEye * 0.75) continue;
      if (segmentIntersectsBoxXZ(enemyEye.x, enemyEye.z, playerEye.x, playerEye.z, box)) {
        return false;
      }
    }
    return true;
  }

  sense(enemyPosition: Vec3, enemyYaw: number, player: PlayerState, dt: number): SenseSnapshot {
    this.enemyPosition = { x: enemyPosition.x, y: enemyPosition.y, z: enemyPosition.z };

    if (this.pendingNoise) {
      this.pendingNoise.ageSeconds += dt;
      if (this.pendingNoise.ageSeconds > ENEMY_SENSE_CONFIG.noiseMemorySeconds) {
        this.pendingNoise = null;
      }
    }

    const effectiveSightRange = this.getEffectiveSightRange();
    const effectiveHearingRange = this.getEffectiveHearingRange();
    const effectiveHearingThreshold = this.getEffectiveHearingThreshold();
    const halfCone = ((this.visionConeDegrees * Math.PI) / 180) * 0.5;
    const hidden = this.isPlayerHidden(player);

    let canSeePlayer = false;
    let sightDistance: number | null = null;

    if (!hidden) {
      const dx = player.position.x - enemyPosition.x;
      const dz = player.position.z - enemyPosition.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= effectiveSightRange) {
        const angleToPlayer = Math.atan2(dx, dz);
        const angleDiff = Math.abs(normalizeAngle(angleToPlayer - enemyYaw));
        const inCone = angleDiff <= halfCone;
        const inProximity = dist <= ENEMY_SENSE_CONFIG.proximitySightRange;
        if ((inCone || inProximity) && this.hasLineOfSight(enemyPosition, player.position, player.crouching)) {
          canSeePlayer = true;
          sightDistance = dist;
        }
      }
    }

    return {
      canSeePlayer,
      sightDistance,
      playerHidden: hidden,
      heardNoise: this.pendingNoise,
      isEvilHour: this.isEvilHour,
      effectiveSightRange,
      effectiveHearingRange,
      effectiveHearingThreshold,
    };
  }

  consumeNoise(): PerceivedNoise | null {
    const noise = this.pendingNoise;
    this.pendingNoise = null;
    return noise;
  }
}
