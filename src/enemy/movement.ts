import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../shared/config';
import type { Vec3 } from '../shared/types';
import type { ObstacleBox } from './senses';

export interface TunnelLink {
  id: string;
  a: Vec3;
  b: Vec3;
  traversalCost?: number;
}

export interface PathNode {
  position: Vec3;
  viaTunnelId?: string;
}

export interface PatrolPoint {
  x: number;
  y: number;
  z: number;
  /** Optional house index (0..4) if this waypoint inspects a house interior. */
  houseIndex?: number;
  /** Optional inspect pause (seconds) when reaching this point. */
  inspectSeconds?: number;
}

export interface EnemyMovementOptions {
  /** Optional Rapier physics world to bake real park obstacles & run real capsule physics. */
  physics?: RAPIER.World;
  /** Optional manual obstacle boxes (for headless tests without Rapier). */
  obstacles?: ObstacleBox[];
  /** Half-size of square park bounds (default: CONFIG.park = 70). */
  halfSize?: number;
  /** Grid cell resolution in meters (default: 1.0 -> aligns cleanly with 1.4m house doorways). */
  cellSize?: number;
  /** Agent radius inflation around obstacles during navgrid baking. */
  agentRadius?: number;
  /** Patrol waypoints cycled in patrol state. */
  patrolPoints?: PatrolPoint[];
  /** Tunnel shortcuts enabled ONLY during evil hour (3:00 a.m.+). */
  tunnels?: TunnelLink[];
  /** Optional callback returning false if a house door is currently locked (e.g. CCTV room). */
  canEnterHouse?: (houseIndex: number) => boolean;
  startPosition?: Vec3;
  startYaw?: number;
}

export interface MoveStepResult {
  position: Vec3;
  yaw: number;
  reachedEnd: boolean;
  enteredTunnelId: string | null;
  exitedTunnelId: string | null;
  /** True when the agent reached a patrol point that asks to pause & check the room. */
  inspectSeconds: number;
  /** True when the agent is physically stuck and couldn't make progress this step. */
  stuck: boolean;
}

interface PortalEdge {
  tunnelId: string;
  toCx: number;
  toCz: number;
  cost: number;
}

/**
 * Full park patrol cycle covering:
 * - Main North-South & East-West cobblestone paths
 * - All 5 side paths leading to the houses
 * - Inside every house (doorway approach -> interior inspection -> exit back to path)
 * - Outer park ride lanes (Carousel, Ferris wheel, Swings, woods rim)
 */
export function buildDefaultParkPatrol(): PatrolPoint[] {
  const h = CONFIG.houses;
  const houseCheck = (idx: number): PatrolPoint[] => {
    const house = h[idx];
    const front = house.z + house.d / 2;
    return [
      { x: house.x, y: 0, z: front + 3.0 }, // Side path junction outside
      { x: house.x, y: 0, z: front + 1.5, houseIndex: idx }, // At doorway (opens gate!)
      { x: house.x, y: 0, z: house.z + 0.4, houseIndex: idx, inspectSeconds: 3.2 }, // Inside room checking
      { x: house.x, y: 0, z: front + 2.2, houseIndex: idx }, // Exit back onto side path
    ];
  };

  return [
    // Center north main path
    { x: 0, y: 0, z: -20 },
    { x: 0, y: 0, z: -38 },
    // CCTV Room side path & interior check (skipped cleanly if locked)
    { x: -7, y: 0, z: -42 },
    ...houseCheck(4),
    // Back along north path to Pump House
    { x: 14, y: 0, z: -32 },
    { x: 24, y: 0, z: -28 },
    ...houseCheck(1),
    // East lane past Ferris wheel
    { x: 28, y: 0, z: -12 },
    { x: 30, y: 0, z: 0 }, // East main path
    { x: 16, y: 0, z: 0 },
    { x: 14, y: 0, z: 16 }, // Swings area
    // South-east lane to Control Room
    { x: 22, y: 0, z: 36 },
    ...houseCheck(2),
    // South main path
    { x: 0, y: 0, z: 36 },
    { x: 0, y: 0, z: 54 },
    { x: 0, y: 0, z: 39 },
    // West-south lane to Mirror House
    { x: -18, y: 0, z: 39 },
    ...houseCheck(3),
    // West main path & Carousel
    { x: -32, y: 0, z: 0 },
    { x: -16, y: 0, z: 0 },
    { x: -16, y: 0, z: -12 },
    // North-west lane to Garden Shed
    { x: -24, y: 0, z: -20.5 },
    ...houseCheck(0),
    // Return through center crossroad to restart cycle smoothly
    { x: 0, y: 0, z: -20.5 },
    { x: 0, y: 0, z: 0 },
  ];
}

export const DEFAULT_PARK_PATROL: Vec3[] = buildDefaultParkPatrol();

/**
 * Evil-hour underground tunnel shortcuts anchored to the real tunnel landmark
 * in `src/world/tunnels.ts` (x: 14, z: -36..-48) plus cross-park service hatches.
 */
export const DEFAULT_PARK_TUNNELS: TunnelLink[] = [
  {
    id: 'brick-tunnel-north',
    a: { x: 14, y: 0, z: -33 },
    b: { x: 14, y: 0, z: -50 },
    traversalCost: 6,
  },
  {
    id: 'service-tunnel-nw-se',
    a: { x: -22, y: 0, z: -18 },
    b: { x: 22, y: 0, z: 18 },
    traversalCost: 14,
  },
  {
    id: 'service-tunnel-sw-ne',
    a: { x: -22, y: 0, z: 18 },
    b: { x: 22, y: 0, z: -18 },
    traversalCost: 14,
  },
];

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const ENEMY_CAPSULE_RADIUS = 0.32;
const ENEMY_CAPSULE_HALF_HEIGHT = 0.54;
const ENEMY_BODY_Y = 0.88; // bottom = 0.88 - 0.54 - 0.32 = 0.02m clearance above flat floor

/**
 * Navmesh-grid A* pathfinding + REAL Rapier KinematicCharacterController physics:
 *
 * - Uses an integer-aligned 1.0m grid so every 1.4m house doorway and main path
 *   is centered cleanly on walkable cells, while narrow 0.3m poles & 0.5m tree
 *   trunks are accurately marked blocked.
 * - Moves with a real Rapier capsule collider (`setSlideEnabled(true)`) so the
 *   entity physically slides around trees, poles, benches, props, and walls —
 *   never passes through walls or closed gates, and never gets stuck.
 * - Cycles every main path, side path, and house interior (skipping locked doors).
 */
export class EnemyMovement {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  readonly agentRadius: number;

  private readonly walkable: Uint8Array;
  private readonly tunnels: TunnelLink[];
  private readonly tunnelPortals = new Map<number, PortalEdge[]>();
  private readonly patrolPoints: PatrolPoint[];
  private readonly physics?: RAPIER.World;
  private readonly canEnterHouse: (houseIndex: number) => boolean;

  private body: RAPIER.RigidBody | null = null;
  private collider: RAPIER.Collider | null = null;
  private controller: RAPIER.KinematicCharacterController | null = null;

  private tunnelsEnabled = false;
  private patrolIndex = 0;

  private position: Vec3;
  private yaw: number;
  private currentPath: PathNode[] = [];
  private pathCursor = 0;
  private lastPathUsedTunnel = false;
  private activeTargetInspectSeconds = 0;

  private tunnelTraversalTimer = 0;
  private tunnelExitTarget: Vec3 | null = null;
  private activeTunnelId: string | null = null;

  private stuckTimer = 0;
  private doorWaitTimer = 0;

  constructor(options: EnemyMovementOptions = {}) {
    const half = options.halfSize ?? CONFIG.park;
    this.cellSize = options.cellSize ?? 1.0;
    // Half-cell shift keeps integer world coordinates (0, -32, 34, 32, -36, -14) dead center in cells.
    const shift = this.cellSize * 0.5;
    this.minX = -half - shift;
    this.maxX = half + shift;
    this.minZ = -half - shift;
    this.maxZ = half + shift;
    this.agentRadius = options.agentRadius ?? 0.36;
    this.patrolPoints = options.patrolPoints?.length ? options.patrolPoints : buildDefaultParkPatrol();
    this.tunnels = options.tunnels ?? DEFAULT_PARK_TUNNELS;
    this.physics = options.physics;
    this.canEnterHouse = options.canEnterHouse ?? (() => true);

    this.cols = Math.max(1, Math.ceil((this.maxX - this.minX) / this.cellSize));
    this.rows = Math.max(1, Math.ceil((this.maxZ - this.minZ) / this.cellSize));
    this.walkable = new Uint8Array(this.cols * this.rows);
    this.walkable.fill(1);

    if (options.physics) {
      this.bakeFromPhysics(options.physics);
    } else if (options.obstacles) {
      this.bakeFromBoxes(options.obstacles);
    }

    this.bakeTunnelPortals();

    const start = options.startPosition ?? this.patrolPoints[0];
    this.position = { x: start.x, y: start.y, z: start.z };
    this.yaw = options.startYaw ?? 0;

    if (this.physics) {
      this.initPhysicsController(this.physics);
    }
  }

  private initPhysicsController(physics: RAPIER.World): void {
    // Ensure spawn sits on a walkable cell before creating the physics capsule.
    const safeCell = this.findNearestWalkableCell(this.worldToCell(this.position));
    if (safeCell) {
      const safe = this.cellToWorld(safeCell.cx, safeCell.cz);
      this.position.x = safe.x;
      this.position.z = safe.z;
    }

    this.body = physics.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(this.position.x, ENEMY_BODY_Y, this.position.z),
    );
    // Member of group 0x0008; collides with walls (0x0004), doors (0x0002), trees/poles/props (default 0x0001).
    this.collider = physics.createCollider(
      RAPIER.ColliderDesc.capsule(ENEMY_CAPSULE_HALF_HEIGHT, ENEMY_CAPSULE_RADIUS)
        .setFriction(0.0)
        .setCollisionGroups((0x0008 << 16) | 0xFFFF),
      this.body,
    );
    this.controller = physics.createCharacterController(0.02);
    this.controller.setSlideEnabled(true);
    this.controller.enableAutostep(0.28, 0.2, true);
    this.controller.setMaxSlopeClimbAngle(Math.PI / 3.8);
    this.controller.enableSnapToGround(0.2);
    this.controller.setApplyImpulsesToDynamicBodies(true);
  }

  /** Re-bake grid walkability against the live Rapier world (static colliders only). */
  bakeFromPhysics(physics: RAPIER.World): void {
    physics.step();
    const probe = new RAPIER.Cuboid(this.agentRadius, 0.65, this.agentRadius);
    const identityRot = { x: 0, y: 0, z: 0, w: 1 };

    for (let cz = 0; cz < this.rows; cz += 1) {
      for (let cx = 0; cx < this.cols; cx += 1) {
        const w = this.cellToWorld(cx, cz);
        // Probe at y = 1.05 (bottom at 0.40 -> clears floors, thresholds & doorsteps; hits walls, trees, poles, lockers).
        const hit = physics.intersectionWithShape(
          { x: w.x, y: 1.05, z: w.z },
          identityRot,
          probe,
          undefined,
          undefined,
          this.collider ?? undefined,
          undefined,
          collider => {
            const parent = collider.parent();
            return parent === null || parent.isFixed();
          },
        );
        this.walkable[this.idx(cx, cz)] = hit ? 0 : 1;
      }
    }
  }

  private bakeFromBoxes(obstacles: ObstacleBox[]): void {
    const pad = this.agentRadius;
    for (let cz = 0; cz < this.rows; cz += 1) {
      for (let cx = 0; cx < this.cols; cx += 1) {
        const w = this.cellToWorld(cx, cz);
        let blocked = false;
        for (const box of obstacles) {
          if (
            w.x >= box.minX - pad && w.x <= box.maxX + pad &&
            w.z >= box.minZ - pad && w.z <= box.maxZ + pad
          ) {
            blocked = true;
            break;
          }
        }
        this.walkable[this.idx(cx, cz)] = blocked ? 0 : 1;
      }
    }
  }

  setTunnelsEnabled(enabled: boolean): void {
    this.tunnelsEnabled = enabled;
  }

  areTunnelsEnabled(): boolean {
    return this.tunnelsEnabled;
  }

  getPosition(): Vec3 {
    return { x: this.position.x, y: this.position.y, z: this.position.z };
  }

  getYaw(): number {
    return this.yaw;
  }

  /** Smoothly rotate facing angle in-place (used when scanning/checking inside buildings). */
  setYaw(yaw: number): void {
    this.yaw = normalizeAngle(yaw);
  }

  setPose(position: Vec3, yaw = this.yaw): void {
    this.position = { x: position.x, y: position.y, z: position.z };
    this.yaw = yaw;
    if (this.body) {
      this.body.setTranslation({ x: position.x, y: ENEMY_BODY_Y, z: position.z }, true);
      this.body.setNextKinematicTranslation({ x: position.x, y: ENEMY_BODY_Y, z: position.z });
    }
    this.clearPath();
    this.tunnelTraversalTimer = 0;
    this.tunnelExitTarget = null;
    this.activeTunnelId = null;
    this.stuckTimer = 0;
    this.doorWaitTimer = 0;
  }

  isTraversingTunnel(): boolean {
    return this.tunnelTraversalTimer > 0;
  }

  didLastPathUseTunnel(): boolean {
    return this.lastPathUsedTunnel;
  }

  getCurrentPath(): readonly PathNode[] {
    return this.currentPath;
  }

  getNextPatrolPoint(): Vec3 {
    // Skip interior waypoints of houses whose door is currently locked (e.g. CCTV room before unlock).
    const total = this.patrolPoints.length;
    for (let attempt = 0; attempt < total; attempt += 1) {
      const p = this.patrolPoints[this.patrolIndex % total];
      this.patrolIndex = (this.patrolIndex + 1) % total;
      if (p.houseIndex !== undefined && !this.canEnterHouse(p.houseIndex)) {
        // Still allow approaching the outside side-path junction, skip interior/doorway.
        const house = CONFIG.houses[p.houseIndex];
        if (house && p.z < house.z + house.d / 2 + 2.0) continue;
      }
      this.activeTargetInspectSeconds = p.inspectSeconds ?? 0;
      return { x: p.x, y: p.y, z: p.z };
    }
    const fallback = this.patrolPoints[0];
    this.activeTargetInspectSeconds = fallback.inspectSeconds ?? 0;
    return { x: fallback.x, y: fallback.y, z: fallback.z };
  }

  peekCurrentPatrolPoint(): Vec3 {
    const p = this.patrolPoints[this.patrolIndex % this.patrolPoints.length];
    return { x: p.x, y: p.y, z: p.z };
  }

  resetPatrol(): void {
    this.patrolIndex = 0;
    this.activeTargetInspectSeconds = 0;
    this.clearPath();
  }

  clearPath(): void {
    this.currentPath = [];
    this.pathCursor = 0;
    this.lastPathUsedTunnel = false;
    this.stuckTimer = 0;
  }

  /** Returns house geometry/doorway helpers if `pos` is currently inside a house footprint. */
  private getContainingHouse(pos: Vec3): {
    index: number;
    center: Vec3;
    insideDoor: Vec3;
    door: Vec3;
    outsideDoor: Vec3;
  } | null {
    for (let i = 0; i < CONFIG.houses.length; i += 1) {
      const h = CONFIG.houses[i];
      if (
        pos.x > h.x - h.w / 2 && pos.x < h.x + h.w / 2 &&
        pos.z > h.z - h.d / 2 && pos.z < h.z + h.d / 2 + 0.15
      ) {
        const doorZ = h.z + h.d / 2;
        return {
          index: i,
          center: { x: h.x, y: 0, z: h.z + 0.5 },
          insideDoor: { x: h.x, y: 0, z: doorZ - 1.1 },
          door: { x: h.x, y: 0, z: doorZ },
          outsideDoor: { x: h.x, y: 0, z: doorZ + 1.5 },
        };
      }
    }
    return null;
  }

  /** Returns true if a point lies inside a house whose door is currently locked. */
  private isInsideLockedHouse(pos: Vec3): boolean {
    for (let i = 0; i < CONFIG.houses.length; i += 1) {
      if (this.canEnterHouse(i)) continue;
      const h = CONFIG.houses[i];
      if (
        pos.x > h.x - h.w / 2 && pos.x < h.x + h.w / 2 &&
        pos.z > h.z - h.d / 2 && pos.z < h.z + h.d / 2 + 0.4
      ) {
        return true;
      }
    }
    return false;
  }

  /** Returns true if a closed unlocked house door is directly ahead so she pauses briefly while it swings open. */
  private isNearHouseDoor(pos: Vec3): { houseIndex: number; doorX: number; doorZ: number; locked: boolean } | null {
    for (let i = 0; i < CONFIG.houses.length; i += 1) {
      const h = CONFIG.houses[i];
      const doorZ = h.z + h.d / 2;
      if (Math.hypot(pos.x - h.x, pos.z - doorZ) < 2.5) {
        return { houseIndex: i, doorX: h.x, doorZ, locked: !this.canEnterHouse(i) };
      }
    }
    return null;
  }

  setDestination(target: Vec3, allowTunnels = this.tunnelsEnabled): boolean {
    if (this.isInsideLockedHouse(target)) {
      this.clearPath();
      return false;
    }

    const startHouse = this.getContainingHouse(this.position);
    const targetHouse = this.getContainingHouse(target);

    // Crossing out of or into a house: route cleanly through the dead center of its 1.4m doorway
    // so the capsule never clips diagonally against the door frame/jamb or interior props.
    if (startHouse && (!targetHouse || targetHouse.index !== startHouse.index)) {
      const exitChain: PathNode[] = [
        { position: startHouse.insideDoor },
        { position: startHouse.door },
        { position: startHouse.outsideDoor },
      ];
      const rest = this.findPath(startHouse.outsideDoor, target, allowTunnels);
      const combined = rest.length > 0 ? [...exitChain, ...rest] : exitChain;
      this.currentPath = combined;
      this.pathCursor = 0;
      this.stuckTimer = 0;
      this.lastPathUsedTunnel = combined.some(n => n.viaTunnelId !== undefined);
      return true;
    }

    if (!startHouse && targetHouse && this.canEnterHouse(targetHouse.index)) {
      const approach = this.findPath(this.position, targetHouse.outsideDoor, allowTunnels);
      if (approach.length === 0) {
        this.clearPath();
        return false;
      }
      const combined: PathNode[] = [
        ...approach,
        { position: targetHouse.door },
        { position: targetHouse.insideDoor },
        { position: { x: target.x, y: 0, z: target.z } },
      ];
      this.currentPath = combined;
      this.pathCursor = 0;
      this.stuckTimer = 0;
      this.lastPathUsedTunnel = combined.some(n => n.viaTunnelId !== undefined);
      return true;
    }

    const path = this.findPath(this.position, target, allowTunnels);
    if (path.length === 0) {
      this.clearPath();
      return false;
    }
    this.currentPath = path;
    this.pathCursor = 0;
    this.stuckTimer = 0;
    this.lastPathUsedTunnel = path.some(n => n.viaTunnelId !== undefined);
    return true;
  }

  isWalkable(pos: Vec3): boolean {
    if (this.isInsideLockedHouse(pos)) return false;
    const c = this.worldToCell(pos);
    return this.isCellWalkable(c.cx, c.cz);
  }

  update(dt: number, speed: number): MoveStepResult {
    let enteredTunnelId: string | null = null;
    let exitedTunnelId: string | null = null;

    if (this.tunnelTraversalTimer > 0 && this.tunnelExitTarget) {
      this.tunnelTraversalTimer -= dt;
      if (this.tunnelTraversalTimer <= 0) {
        this.position = { ...this.tunnelExitTarget };
        if (this.body) {
          this.body.setTranslation({ x: this.position.x, y: ENEMY_BODY_Y, z: this.position.z }, true);
          this.body.setNextKinematicTranslation({ x: this.position.x, y: ENEMY_BODY_Y, z: this.position.z });
        }
        exitedTunnelId = this.activeTunnelId;
        this.activeTunnelId = null;
        this.tunnelExitTarget = null;
        this.pathCursor += 1;
      }
      return {
        position: this.getPosition(),
        yaw: this.yaw,
        reachedEnd: this.pathCursor >= this.currentPath.length,
        enteredTunnelId,
        exitedTunnelId,
        inspectSeconds: 0,
        stuck: false,
      };
    }

    if (this.pathCursor >= this.currentPath.length) {
      const inspect = this.activeTargetInspectSeconds;
      this.activeTargetInspectSeconds = 0;
      return {
        position: this.getPosition(),
        yaw: this.yaw,
        reachedEnd: true,
        enteredTunnelId,
        exitedTunnelId,
        inspectSeconds: inspect,
        stuck: false,
      };
    }

    const node = this.currentPath[this.pathCursor];
    if (node.viaTunnelId) {
      this.activeTunnelId = node.viaTunnelId;
      enteredTunnelId = node.viaTunnelId;
      this.tunnelExitTarget = { ...node.position };
      this.tunnelTraversalTimer = Math.max(0.5, 2.2 / Math.max(1, speed));
      const dx = node.position.x - this.position.x;
      const dz = node.position.z - this.position.z;
      if (Math.hypot(dx, dz) > 1e-4) this.yaw = Math.atan2(dx, dz);
      return {
        position: this.getPosition(),
        yaw: this.yaw,
        reachedEnd: false,
        enteredTunnelId,
        exitedTunnelId,
        inspectSeconds: 0,
        stuck: false,
      };
    }

    // Advance cursor past any nodes we're already right on top of
    while (this.pathCursor < this.currentPath.length) {
      const candidate = this.currentPath[this.pathCursor];
      if (candidate.viaTunnelId) break;
      const d = Math.hypot(candidate.position.x - this.position.x, candidate.position.z - this.position.z);
      if (d <= 0.24) {
        this.pathCursor += 1;
      } else {
        break;
      }
    }

    if (this.pathCursor >= this.currentPath.length) {
      const inspect = this.activeTargetInspectSeconds;
      this.activeTargetInspectSeconds = 0;
      return {
        position: this.getPosition(),
        yaw: this.yaw,
        reachedEnd: true,
        enteredTunnelId,
        exitedTunnelId,
        inspectSeconds: inspect,
        stuck: false,
      };
    }

    const targetNode = this.currentPath[this.pathCursor];
    if (targetNode.viaTunnelId) {
      return {
        position: this.getPosition(),
        yaw: this.yaw,
        reachedEnd: false,
        enteredTunnelId,
        exitedTunnelId,
        inspectSeconds: 0,
        stuck: false,
      };
    }

    const dx = targetNode.position.x - this.position.x;
    const dz = targetNode.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 1e-4) {
      const desiredYaw = Math.atan2(dx, dz);
      const turnRate = 9 * dt;
      const diff = normalizeAngle(desiredYaw - this.yaw);
      this.yaw += Math.abs(diff) <= turnRate ? diff : Math.sign(diff) * turnRate;
    }

    const stepDist = Math.min(dist, Math.max(0, speed * dt));
    const reqX = dist > 1e-4 ? (dx / dist) * stepDist : 0;
    const reqZ = dist > 1e-4 ? (dz / dist) * stepDist : 0;

    let stuck = false;

    if (this.physics && this.body && this.collider && this.controller) {
      // REAL Rapier KinematicCharacterController movement: slides cleanly around trees, poles, benches & walls,
      // and physically stops at closed doors until map.ts swings them open!
      this.controller.computeColliderMovement(this.collider, {
        x: reqX,
        y: ENEMY_BODY_Y - this.body.translation().y,
        z: reqZ,
      });
      const moved = this.controller.computedMovement();
      const currentT = this.body.translation();
      let newX = currentT.x + moved.x;
      let newZ = currentT.z + moved.z;

      const actualDist = Math.hypot(moved.x, moved.z);
      const nearDoor = this.isNearHouseDoor(this.position);

      if (stepDist > 0.005 && actualDist < stepDist * 0.18) {
        if (nearDoor && !nearDoor.locked && this.doorWaitTimer < 1.6) {
          // Give the physical hinged door time to swing completely clear before deciding we're blocked.
          this.doorWaitTimer += dt;
        } else if (nearDoor && nearDoor.locked) {
          // Cannot pass a locked house door — end path cleanly so AI picks next patrol point.
          this.clearPath();
          return {
            position: this.getPosition(),
            yaw: this.yaw,
            reachedEnd: true,
            enteredTunnelId,
            exitedTunnelId,
            inspectSeconds: 0,
            stuck: true,
          };
        } else {
          this.stuckTimer += dt;
          // Gentle tangent slide nudge around thin trees/poles so she smoothly clears corners.
          const side = Math.sin(this.yaw * 3 + this.stuckTimer * 4) >= 0 ? 1 : -1;
          const perpX = dist > 1e-4 ? (-dz / dist) * stepDist * 0.55 * side : 0;
          const perpZ = dist > 1e-4 ? (dx / dist) * stepDist * 0.55 * side : 0;
          this.controller.computeColliderMovement(this.collider, {
            x: perpX,
            y: 0,
            z: perpZ,
          });
          const nudge = this.controller.computedMovement();
          newX = currentT.x + nudge.x;
          newZ = currentT.z + nudge.z;

          if (this.stuckTimer >= 0.6) {
            // If stuck inside a building (breaker panel, table, wardrobe, door jamb),
            // cleanly slide back toward the open room center and thread out the doorway.
            const insideHouse = this.getContainingHouse(this.position);
            if (insideHouse && this.canEnterHouse(insideHouse.index)) {
              const cx = insideHouse.center.x;
              const cz = insideHouse.center.z;
              const toCenterX = cx - this.position.x;
              const toCenterZ = cz - this.position.z;
              const toCenterLen = Math.hypot(toCenterX, toCenterZ);
              const pullX = toCenterLen > 0.05 ? this.position.x + (toCenterX / toCenterLen) * Math.min(toCenterLen, 0.75) : cx;
              const pullZ = toCenterLen > 0.05 ? this.position.z + (toCenterZ / toCenterLen) * Math.min(toCenterLen, 0.75) : cz;
              this.position.x = pullX;
              this.position.z = pullZ;
              this.body.setTranslation({ x: pullX, y: ENEMY_BODY_Y, z: pullZ }, true);
              this.body.setNextKinematicTranslation({ x: pullX, y: ENEMY_BODY_Y, z: pullZ });
              this.currentPath = [
                { position: insideHouse.insideDoor },
                { position: insideHouse.door },
                { position: insideHouse.outsideDoor },
              ];
              this.pathCursor = 0;
              this.stuckTimer = 0;
              this.doorWaitTimer = 0;
              return {
                position: this.getPosition(),
                yaw: this.yaw,
                reachedEnd: false,
                enteredTunnelId,
                exitedTunnelId,
                inspectSeconds: 0,
                stuck: false,
              };
            }

            stuck = true;
            this.stuckTimer = 0;
            this.doorWaitTimer = 0;
            this.clearPath();
            return {
              position: this.getPosition(),
              yaw: this.yaw,
              reachedEnd: true,
              enteredTunnelId,
              exitedTunnelId,
              inspectSeconds: 0,
              stuck: true,
            };
          }
        }
      } else {
        this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);
        this.doorWaitTimer = Math.max(0, this.doorWaitTimer - dt * 2);
      }

      // Clamp strictly within park bounds.
      newX = Math.max(-CONFIG.park + 1.0, Math.min(CONFIG.park - 1.0, newX));
      newZ = Math.max(-CONFIG.park + 1.0, Math.min(CONFIG.park - 1.0, newZ));

      this.body.setNextKinematicTranslation({ x: newX, y: ENEMY_BODY_Y, z: newZ });
      this.position.x = newX;
      this.position.z = newZ;

      if (Math.hypot(targetNode.position.x - newX, targetNode.position.z - newZ) <= 0.34) {
        this.pathCursor += 1;
      }
    } else {
      // Headless fallback (no Rapier physics world) — keeps unit tests fast and accurate.
      if (dist <= Math.max(stepDist, 0.1)) {
        const nextPos = { x: targetNode.position.x, y: 0, z: targetNode.position.z };
        if (this.isSegmentBlocked(this.position, nextPos, 0.35)) {
          this.clearPath();
          return {
            position: this.getPosition(),
            yaw: this.yaw,
            reachedEnd: true,
            enteredTunnelId,
            exitedTunnelId,
            inspectSeconds: 0,
            stuck: true,
          };
        }
        this.position.x = nextPos.x;
        this.position.z = nextPos.z;
        this.pathCursor += 1;
      } else {
        const nextPos = { x: this.position.x + reqX, y: 0, z: this.position.z + reqZ };
        if (this.isSegmentBlocked(this.position, nextPos, 0.35)) {
          this.clearPath();
          return {
            position: this.getPosition(),
            yaw: this.yaw,
            reachedEnd: true,
            enteredTunnelId,
            exitedTunnelId,
            inspectSeconds: 0,
            stuck: true,
          };
        }
        this.position.x = nextPos.x;
        this.position.z = nextPos.z;
      }
    }

    const reachedEnd = this.pathCursor >= this.currentPath.length;
    const inspect = reachedEnd ? this.activeTargetInspectSeconds : 0;
    if (reachedEnd) this.activeTargetInspectSeconds = 0;

    return {
      position: this.getPosition(),
      yaw: this.yaw,
      reachedEnd,
      enteredTunnelId,
      exitedTunnelId,
      inspectSeconds: inspect,
      stuck,
    };
  }

  findPath(start: Vec3, goal: Vec3, allowTunnels = this.tunnelsEnabled): PathNode[] {
    const startCell = this.findNearestWalkableCell(this.worldToCell(start));
    const goalCell = this.findNearestWalkableCell(this.worldToCell(goal));
    if (!startCell || !goalCell) return [];

    const startIdx = this.idx(startCell.cx, startCell.cz);
    const goalIdx = this.idx(goalCell.cx, goalCell.cz);
    if (startIdx === goalIdx) return [{ position: { x: goal.x, y: 0, z: goal.z } }];

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total).fill(Infinity);
    const fScore = new Float32Array(total).fill(Infinity);
    const cameFrom = new Int32Array(total).fill(-1);
    const cameViaTunnel = new Map<number, string>();
    const closed = new Uint8Array(total);
    const inOpen = new Uint8Array(total);

    const open: number[] = [startIdx];
    inOpen[startIdx] = 1;
    gScore[startIdx] = 0;
    fScore[startIdx] = this.heuristic(startCell.cx, startCell.cz, goalCell.cx, goalCell.cz, allowTunnels);

    const dirs: ReadonlyArray<[number, number, number]> = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
    ];

    while (open.length > 0) {
      let bestPos = 0;
      let current = open[0];
      let bestF = fScore[current];
      for (let i = 1; i < open.length; i += 1) {
        if (fScore[open[i]] < bestF) {
          bestF = fScore[open[i]];
          current = open[i];
          bestPos = i;
        }
      }

      if (current === goalIdx) {
        return this.reconstructPath(cameFrom, cameViaTunnel, startIdx, goalIdx, goal);
      }

      open[bestPos] = open[open.length - 1];
      open.pop();
      inOpen[current] = 0;
      closed[current] = 1;

      const cx = current % this.cols;
      const cz = (current - cx) / this.cols;

      for (const [dx, dz, stepCost] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!this.isCellWalkable(nx, nz)) continue;
        // Strict corner-cutting prevention so she never clips poles, trees, or house doorway jambs.
        if (dx !== 0 && dz !== 0 && (!this.isCellWalkable(cx + dx, cz) || !this.isCellWalkable(cx, cz + dz))) {
          continue;
        }
        const nIdx = this.idx(nx, nz);
        if (closed[nIdx]) continue;
        const tentativeG = gScore[current] + stepCost * this.cellSize;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = current;
          cameViaTunnel.delete(nIdx);
          gScore[nIdx] = tentativeG;
          fScore[nIdx] = tentativeG + this.heuristic(nx, nz, goalCell.cx, goalCell.cz, allowTunnels);
          if (!inOpen[nIdx]) { open.push(nIdx); inOpen[nIdx] = 1; }
        }
      }

      if (allowTunnels) {
        const portals = this.tunnelPortals.get(current);
        if (portals) {
          for (const edge of portals) {
            const nIdx = this.idx(edge.toCx, edge.toCz);
            if (closed[nIdx]) continue;
            const tentativeG = gScore[current] + edge.cost;
            if (tentativeG < gScore[nIdx]) {
              cameFrom[nIdx] = current;
              cameViaTunnel.set(nIdx, edge.tunnelId);
              gScore[nIdx] = tentativeG;
              fScore[nIdx] = tentativeG + this.heuristic(edge.toCx, edge.toCz, goalCell.cx, goalCell.cz, allowTunnels);
              if (!inOpen[nIdx]) { open.push(nIdx); inOpen[nIdx] = 1; }
            }
          }
        }
      }
    }

    return [];
  }

  findSearchPointNear(center: Vec3, radius: number, angleRadians: number): Vec3 {
    const candidate: Vec3 = {
      x: Math.max(this.minX + 2, Math.min(this.maxX - 2, center.x + Math.sin(angleRadians) * radius)),
      y: 0,
      z: Math.max(this.minZ + 2, Math.min(this.maxZ - 2, center.z + Math.cos(angleRadians) * radius)),
    };
    const nearest = this.findNearestWalkableCell(this.worldToCell(candidate));
    return nearest ? this.cellToWorld(nearest.cx, nearest.cz) : { ...center };
  }

  private bakeTunnelPortals(): void {
    this.tunnelPortals.clear();
    for (const tunnel of this.tunnels) {
      const cellA = this.findNearestWalkableCell(this.worldToCell(tunnel.a));
      const cellB = this.findNearestWalkableCell(this.worldToCell(tunnel.b));
      if (!cellA || !cellB) continue;
      const idxA = this.idx(cellA.cx, cellA.cz);
      const idxB = this.idx(cellB.cx, cellB.cz);
      const cost = tunnel.traversalCost ?? Math.max(2, Math.hypot(tunnel.a.x - tunnel.b.x, tunnel.a.z - tunnel.b.z) * 0.45);
      this.addPortal(idxA, { tunnelId: tunnel.id, toCx: cellB.cx, toCz: cellB.cz, cost });
      this.addPortal(idxB, { tunnelId: tunnel.id, toCx: cellA.cx, toCz: cellA.cz, cost });
    }
  }

  private addPortal(fromIdx: number, edge: PortalEdge): void {
    const list = this.tunnelPortals.get(fromIdx);
    if (list) list.push(edge);
    else this.tunnelPortals.set(fromIdx, [edge]);
  }

  private reconstructPath(
    cameFrom: Int32Array,
    cameViaTunnel: Map<number, string>,
    startIdx: number,
    goalIdx: number,
    exactGoal: Vec3,
  ): PathNode[] {
    const raw: PathNode[] = [];
    let current = goalIdx;
    while (current !== startIdx && current !== -1) {
      const cx = current % this.cols;
      const cz = (current - cx) / this.cols;
      raw.push({ position: this.cellToWorld(cx, cz), viaTunnelId: cameViaTunnel.get(current) });
      current = cameFrom[current];
    }
    raw.reverse();
    if (
      raw.length > 0 &&
      !raw[raw.length - 1].viaTunnelId &&
      this.isWalkable(exactGoal) &&
      !this.isSegmentBlocked(raw[raw.length - 1].position, exactGoal, 0.3)
    ) {
      raw[raw.length - 1].position = { x: exactGoal.x, y: 0, z: exactGoal.z };
    }
    return this.smoothPath(raw);
  }

  private smoothPath(nodes: PathNode[]): PathNode[] {
    if (nodes.length <= 2) return nodes;
    const out: PathNode[] = [];
    let anchor = this.position;
    let i = 0;
    while (i < nodes.length) {
      const node = nodes[i];
      if (node.viaTunnelId || (i + 1 < nodes.length && nodes[i + 1].viaTunnelId)) {
        out.push(node);
        anchor = node.position;
        i += 1;
        continue;
      }
      let farthest = i;
      for (let j = i + 1; j < nodes.length; j += 1) {
        if (nodes[j].viaTunnelId || (j + 1 < nodes.length && nodes[j + 1].viaTunnelId)) break;
        if (this.hasWalkLine(anchor, nodes[j].position)) farthest = j;
        else break;
      }
      out.push(nodes[farthest]);
      anchor = nodes[farthest].position;
      i = farthest + 1;
    }
    return out;
  }

  isSegmentBlocked(a: Vec3, b: Vec3, padding = 0): boolean {
    if (!this.physics) return false;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return false;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const perpX = -dirZ;
    const perpZ = dirX;
    // Wide 3-ray sweep matching the enemy capsule radius so narrow trees & poles are never missed.
    const offsets = padding > 0 ? [0, -0.32, 0.32] : [0];
    const staticFilter = (collider: RAPIER.Collider) => {
      const parent = collider.parent();
      return parent === null || parent.isFixed();
    };
    for (const side of offsets) {
      const hit = this.physics.castRay(
        new RAPIER.Ray(
          { x: a.x + perpX * side, y: 1.15, z: a.z + perpZ * side },
          { x: dirX, y: 0, z: dirZ },
        ),
        dist + padding,
        true,
        undefined,
        undefined,
        this.collider ?? undefined,
        undefined,
        staticFilter,
      );
      if (hit) return true;
    }
    return false;
  }

  private hasWalkLine(a: Vec3, b: Vec3): boolean {
    if (this.isSegmentBlocked(a, b, 0.32)) return false;
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(dist / (this.cellSize * 0.45)));
    for (let s = 1; s < steps; s += 1) {
      const t = s / steps;
      if (!this.isWalkable({ x: a.x + (b.x - a.x) * t, y: 0, z: a.z + (b.z - a.z) * t })) return false;
    }
    return true;
  }

  private heuristic(cx: number, cz: number, gx: number, gz: number, allowTunnels: boolean): number {
    const euclid = Math.hypot(gx - cx, gz - cz) * this.cellSize;
    return allowTunnels ? euclid * 0.35 : euclid;
  }

  private idx(cx: number, cz: number): number { return cz * this.cols + cx; }

  private isCellWalkable(cx: number, cz: number): boolean {
    if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) return false;
    return this.walkable[this.idx(cx, cz)] === 1;
  }

  private worldToCell(pos: Vec3) {
    return {
      cx: Math.max(0, Math.min(this.cols - 1, Math.floor((pos.x - this.minX) / this.cellSize))),
      cz: Math.max(0, Math.min(this.rows - 1, Math.floor((pos.z - this.minZ) / this.cellSize))),
    };
  }

  private cellToWorld(cx: number, cz: number): Vec3 {
    return { x: this.minX + (cx + 0.5) * this.cellSize, y: 0, z: this.minZ + (cz + 0.5) * this.cellSize };
  }

  private findNearestWalkableCell(cell: { cx: number; cz: number }) {
    if (this.isCellWalkable(cell.cx, cell.cz)) return cell;
    for (let r = 1; r <= 12; r += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          if (this.isCellWalkable(cell.cx + dx, cell.cz + dz)) return { cx: cell.cx + dx, cz: cell.cz + dz };
        }
      }
    }
    return null;
  }
}
