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

export interface EnemyMovementOptions {
  /** Optional Rapier physics world to bake real park obstacles (trees/houses/fences). */
  physics?: RAPIER.World;
  /** Optional manual obstacle boxes (for headless tests without Rapier). */
  obstacles?: ObstacleBox[];
  /** Half-size of square park bounds (default: CONFIG.park = 70). */
  halfSize?: number;
  /** Grid cell resolution in meters (default: 2.0 -> 70x70 = 4,900 cells). */
  cellSize?: number;
  /** Agent radius inflation around obstacles. */
  agentRadius?: number;
  /** Patrol waypoints cycled in patrol state. */
  patrolPoints?: Vec3[];
  /** Tunnel shortcuts enabled ONLY during evil hour (3:00 a.m.+). */
  tunnels?: TunnelLink[];
  startPosition?: Vec3;
  startYaw?: number;
}

export interface MoveStepResult {
  position: Vec3;
  yaw: number;
  reachedEnd: boolean;
  enteredTunnelId: string | null;
  exitedTunnelId: string | null;
}

interface PortalEdge {
  tunnelId: string;
  toCx: number;
  toCz: number;
  cost: number;
}

/**
 * Default park patrol loop around the central crossroad, houses, and tunnel mouth.
 */
export const DEFAULT_PARK_PATROL: Vec3[] = [
  { x: 0, y: 0, z: -30 },
  { x: 24, y: 0, z: -22 },
  { x: 28, y: 0, z: 0 },
  { x: 22, y: 0, z: 24 },
  { x: 0, y: 0, z: 30 },
  { x: -24, y: 0, z: 22 },
  { x: -28, y: 0, z: 0 },
  { x: -22, y: 0, z: -22 },
];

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

/**
 * Navmesh-grid A* pathfinding and smooth steering for the enemy.
 *
 * - Bakes directly from Rapier physics colliders when provided (avoids all 280 trees,
 *   4 houses, fences, lamp posts, benches, and tunnel walls in the real park).
 * - Unlocks bidirectional `TunnelLink` shortcut edges only during evil hour (3:00 a.m.+).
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
  private readonly patrolPoints: Vec3[];
  private readonly physics?: RAPIER.World;

  private tunnelsEnabled = false;
  private patrolIndex = 0;

  private position: Vec3;
  private yaw: number;
  private currentPath: PathNode[] = [];
  private pathCursor = 0;
  private lastPathUsedTunnel = false;

  private tunnelTraversalTimer = 0;
  private tunnelExitTarget: Vec3 | null = null;
  private activeTunnelId: string | null = null;

  constructor(options: EnemyMovementOptions = {}) {
    const half = options.halfSize ?? CONFIG.park;
    this.minX = -half;
    this.maxX = half;
    this.minZ = -half;
    this.maxZ = half;
    this.cellSize = options.cellSize ?? 2.0;
    this.agentRadius = options.agentRadius ?? 0.65;
    this.patrolPoints = options.patrolPoints?.length ? options.patrolPoints : DEFAULT_PARK_PATROL;
    this.tunnels = options.tunnels ?? DEFAULT_PARK_TUNNELS;
    this.physics = options.physics;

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
  }

  /** Re-bake grid walkability against the live Rapier world (static colliders only). */
  bakeFromPhysics(physics: RAPIER.World): void {
    // Ensure newly added static colliders are indexed in Rapier's query pipeline.
    physics.step();
    const probe = new RAPIER.Cuboid(this.agentRadius, 0.7, this.agentRadius);
    const identityRot = { x: 0, y: 0, z: 0, w: 1 };

    for (let cz = 0; cz < this.rows; cz += 1) {
      for (let cx = 0; cx < this.cols; cx += 1) {
        const w = this.cellToWorld(cx, cz);
        // Probe above ground (y = 1.1 -> bottom at 0.4, clears floor slab cleanly).
        const hit = physics.intersectionWithShape(
          { x: w.x, y: 1.1, z: w.z },
          identityRot,
          probe,
          undefined,
          undefined,
          undefined,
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

  setPose(position: Vec3, yaw = this.yaw): void {
    this.position = { x: position.x, y: position.y, z: position.z };
    this.yaw = yaw;
    this.clearPath();
    this.tunnelTraversalTimer = 0;
    this.tunnelExitTarget = null;
    this.activeTunnelId = null;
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
    const p = this.patrolPoints[this.patrolIndex % this.patrolPoints.length];
    this.patrolIndex = (this.patrolIndex + 1) % this.patrolPoints.length;
    return { ...p };
  }

  peekCurrentPatrolPoint(): Vec3 {
    return { ...this.patrolPoints[this.patrolIndex % this.patrolPoints.length] };
  }

  resetPatrol(): void {
    this.patrolIndex = 0;
    this.clearPath();
  }

  clearPath(): void {
    this.currentPath = [];
    this.pathCursor = 0;
    this.lastPathUsedTunnel = false;
  }

  setDestination(target: Vec3, allowTunnels = this.tunnelsEnabled): boolean {
    const path = this.findPath(this.position, target, allowTunnels);
    if (path.length === 0) {
      this.clearPath();
      return false;
    }
    this.currentPath = path;
    this.pathCursor = 0;
    this.lastPathUsedTunnel = path.some(n => n.viaTunnelId !== undefined);
    return true;
  }

  isWalkable(pos: Vec3): boolean {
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
      };
    }

    if (this.pathCursor >= this.currentPath.length) {
      return { position: this.getPosition(), yaw: this.yaw, reachedEnd: true, enteredTunnelId, exitedTunnelId };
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
      return { position: this.getPosition(), yaw: this.yaw, reachedEnd: false, enteredTunnelId, exitedTunnelId };
    }

    let remaining = speed * dt;
    while (remaining > 0 && this.pathCursor < this.currentPath.length) {
      const targetNode = this.currentPath[this.pathCursor];
      if (targetNode.viaTunnelId) break;

      const dx = targetNode.position.x - this.position.x;
      const dz = targetNode.position.z - this.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 1e-4) {
        const desiredYaw = Math.atan2(dx, dz);
        const turnRate = 9 * dt;
        const diff = normalizeAngle(desiredYaw - this.yaw);
        this.yaw += Math.abs(diff) <= turnRate ? diff : Math.sign(diff) * turnRate;
      }

      if (dist <= Math.max(remaining, 0.1)) {
        const nextPos = { x: targetNode.position.x, y: 0, z: targetNode.position.z };
        if (this.isSegmentBlocked(this.position, nextPos, 0.35)) {
          this.clearPath();
          return { position: this.getPosition(), yaw: this.yaw, reachedEnd: true, enteredTunnelId, exitedTunnelId };
        }
        this.position.x = nextPos.x;
        this.position.z = nextPos.z;
        remaining -= dist;
        this.pathCursor += 1;
      } else {
        const ratio = remaining / dist;
        const nextPos = { x: this.position.x + dx * ratio, y: 0, z: this.position.z + dz * ratio };
        if (this.isSegmentBlocked(this.position, nextPos, 0.35)) {
          this.clearPath();
          return { position: this.getPosition(), yaw: this.yaw, reachedEnd: true, enteredTunnelId, exitedTunnelId };
        }
        this.position.x = nextPos.x;
        this.position.z = nextPos.z;
        remaining = 0;
      }
    }

    return {
      position: this.getPosition(),
      yaw: this.yaw,
      reachedEnd: this.pathCursor >= this.currentPath.length,
      enteredTunnelId,
      exitedTunnelId,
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
      !this.isSegmentBlocked(raw[raw.length - 1].position, exactGoal)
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
    const offsets = padding > 0 ? [0, -0.25, 0.25] : [0];
    const staticFilter = (collider: RAPIER.Collider) => {
      const parent = collider.parent();
      return parent === null || parent.isFixed();
    };
    for (const side of offsets) {
      const hit = this.physics.castRay(
        new RAPIER.Ray(
          { x: a.x + perpX * side, y: 1.2, z: a.z + perpZ * side },
          { x: dirX, y: 0, z: dirZ },
        ),
        dist + padding,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        staticFilter,
      );
      if (hit) return true;
    }
    return false;
  }

  private hasWalkLine(a: Vec3, b: Vec3): boolean {
    if (this.isSegmentBlocked(a, b, 0.25)) return false;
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
    for (let r = 1; r <= 10; r += 1) {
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
