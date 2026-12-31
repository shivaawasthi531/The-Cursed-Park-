import { CONFIG } from '../shared/config';
import { on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { RIDE_POSITIONS, type EnemyReveal } from '../world/rides';
import { SIDE_PATHS } from '../world/path';

export interface ParkMapOptions {
  /** Initial expanded state (false = compact handheld corner map, true = held full map). */
  startExpanded?: boolean;
}

/**
 * Handheld Park Map overlay for the player.
 * - Always shows a compact corner map with the player's LIVE location & landmarks.
 * - Press `M` to raise/lower the large handheld map view.
 * - Subscribes to `puzzleSolved` to highlight drained tunnel & powered rides live.
 * - Shows an enemy blip ONLY when revealed from the Ferris wheel.
 */
export function createParkMap(options: ParkMapOptions = {}) {
  let expanded = options.startExpanded ?? false;
  let tunnelDrained = false;
  let powerOn = false;
  const solved = new Set<string>();
  const revealed = new Set<string>();
  let trees: Array<{ x: number; z: number }> = [];

  on('puzzleSolved', ({ reward }) => {
    if (reward === 'tunnel') tunnelDrained = true;
    if (reward === 'power') powerOn = true;
    solved.add(reward);
  });

  const dim = document.createElement('div');
  dim.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.42);z-index:6;display:none;pointer-events:none';
  document.body.append(dim);
  const wrap = document.createElement('div');
  wrap.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:8;pointer-events:none;' +
    'border:2px solid #8a7350;border-radius:8px;background:#cbbb91;' +
    'box-shadow:0 8px 28px rgba(0,0,0,0.65);padding:6px;transition:all 0.18s ease;';

  const canvas = document.createElement('canvas');
  const caption = document.createElement('div');
  caption.style.cssText = 'text-align:center;color:#45351f;font:11px Georgia,serif;margin-top:4px;letter-spacing:0.04em;';
  wrap.append(canvas, caption);
  document.body.append(wrap);

  function applyLayout(): void {
    const size = expanded ? 640 : 156;
    canvas.width = size;
    canvas.height = size;
    canvas.style.width = expanded ? 'min(84vmin, 760px)' : '156px';
    canvas.style.height = expanded ? 'min(84vmin, 760px)' : '156px';
    if (expanded) {
      dim.style.display = 'block';
      wrap.style.left = '50%'; wrap.style.top = '50%'; wrap.style.right = 'auto'; wrap.style.bottom = 'auto';
      wrap.style.transform = 'translate(-50%, -50%)';
      wrap.style.background = '#d8c99f';
      caption.style.color = '#45351f';
      caption.textContent = 'CURSED PARK FIELD MAP — M to lower';
    } else {
      dim.style.display = 'none';
      wrap.style.left = 'auto'; wrap.style.top = 'auto'; wrap.style.right = '16px'; wrap.style.bottom = '16px';
      wrap.style.transform = 'none'; wrap.style.background = 'rgba(16,14,10,0.88)';
      caption.style.color = '#d6c7a8'; caption.textContent = 'Map [M]';
      if (matchMedia('(pointer: coarse)').matches) { wrap.style.top = '44px'; wrap.style.bottom = 'auto'; }
    }
  }
  applyLayout();

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.repeat) {
      expanded = !expanded;
      applyLayout();
    }
  });

  const g = canvas.getContext('2d')!;
  const half = CONFIG.park;
  const toMap = (wx: number, wz: number, size: number) => ({
    x: ((wx + half) / (half * 2)) * size,
    y: ((wz + half) / (half * 2)) * size,
  });

  function draw(playerPos: Vec3, reveal: EnemyReveal | null, entityPosition?: Vec3, yaw = 0): void {
    const s = canvas.width;
    const scale = s / 156;
    g.clearRect(0, 0, s, s);

    // Aged paper with a restrained hand-drawn grain.
    g.fillStyle = expanded ? '#d8c99f' : '#1b1813';
    g.fillRect(0, 0, s, s);
    if (expanded) {
      g.save(); g.globalAlpha = 0.11; g.fillStyle = '#6b5130';
      for (let i = 0; i < 720; i += 1) {
        const x = (i * 73) % s, y = (i * 131) % s;
        g.fillRect(x, y, 1 + i % 2, 1);
      }
      g.restore();
    }

    // Border & compass
    g.strokeStyle = '#5c4b34';
    g.lineWidth = 2;
    g.strokeRect(2, 2, s - 4, s - 4);

    // Central crossroad paths
    const mid = s / 2;
    g.fillStyle = '#3a3228';
    g.fillRect(mid - 3 * scale, 0, 6 * scale, s);
    g.fillRect(0, mid - 3 * scale, s, 6 * scale);
    g.strokeStyle = expanded ? '#54452f' : '#5c4b34'; g.lineWidth = 2 * scale; g.setLineDash([5 * scale, 3 * scale]);
    g.strokeRect(5 * scale, 5 * scale, s - 10 * scale, s - 10 * scale); g.setLineDash([]);

    // Side paths to the houses
    for (const q of SIDE_PATHS) {
      const a = toMap(q.x - q.w / 2, q.z - q.d / 2, s), k = s / (half * 2);
      g.fillRect(a.x, a.y, q.w * k, q.d * k);
    }

    // Trees as small hand-drawn marks
    if (trees.length) {
      g.fillStyle = expanded ? 'rgba(56, 74, 42, 0.55)' : 'rgba(65, 92, 52, 0.48)';
      for (const tree of trees) {
        const tp = toMap(tree.x, tree.z, s);
        g.beginPath();
        g.arc(tp.x, tp.y, Math.max(1.2, 1.5 * scale), 0, Math.PI * 2);
        g.fill();
      }
    }

    // Toy train track
    const tw = toMap(RIDE_POSITIONS.trainWest.x, RIDE_POSITIONS.trainWest.z, s);
    const te = toMap(RIDE_POSITIONS.trainEast.x, RIDE_POSITIONS.trainEast.z, s);
    g.strokeStyle = powerOn ? '#60a5fa' : '#52525b';
    g.lineWidth = 2 * scale;
    g.beginPath();
    g.moveTo(tw.x, tw.y);
    g.lineTo(te.x, te.y);
    g.stroke();

    // Carousel dampening zone circle
    const car = toMap(RIDE_POSITIONS.carousel.x, RIDE_POSITIONS.carousel.z, s);
    if (powerOn) {
      g.fillStyle = 'rgba(244, 114, 182, 0.16)';
      g.beginPath();
      g.arc(car.x, car.y, (RIDE_POSITIONS.carousel.radius / (half * 2)) * s, 0, Math.PI * 2);
      g.fill();
    }

    const landmark = (wx: number, wz: number, label: string, color: string, sq = true) => {
      const p = toMap(wx, wz, s);
      g.fillStyle = color;
      if (sq) {
        g.fillRect(p.x - 3.5 * scale, p.y - 3.5 * scale, 7 * scale, 7 * scale);
      } else {
        g.beginPath();
        g.arc(p.x, p.y, 3.5 * scale, 0, Math.PI * 2);
        g.fill();
      }
      if (expanded) {
        g.fillStyle = '#2c2013';
        g.font = 'bold 11px Georgia, serif';
        g.textAlign = 'center';
        g.fillText(label, p.x, p.y - 9);
      }
    };

    // 4 Houses
    landmark(-32, -26, 'Shed', '#a16207');
    landmark(34, -34, 'Pump House', tunnelDrained ? '#34d399' : '#c2410c');
    landmark(32, 30, 'Control Room', powerOn ? '#34d399' : '#d97706');
    landmark(-36, 32, 'Mirror House', powerOn ? '#38bdf8' : '#64748b');
    landmark(-14, -48, 'CCTV Room', solved.has('cctvAccess') ? '#34d399' : '#71717a');

    // Tunnel mouth
    landmark(14, -40, tunnelDrained ? 'Tunnel (Open)' : 'Tunnel (Flooded)', tunnelDrained ? '#34d399' : '#3b82f6');

    // Rides
    landmark(RIDE_POSITIONS.carousel.x, RIDE_POSITIONS.carousel.z, 'Carousel', powerOn ? '#f472b6' : '#52525b', false);
    landmark(RIDE_POSITIONS.ferris.x, RIDE_POSITIONS.ferris.z, 'Ferris', powerOn ? '#fbbf24' : '#52525b', false);
    landmark(RIDE_POSITIONS.swings.x, RIDE_POSITIONS.swings.z, 'Swings', powerOn ? '#c084fc' : '#52525b', false);

    // Optional Ferris-wheel enemy reveal blip
    if (reveal) {
      const ep = toMap(reveal.position.x, reveal.position.z, s);
      g.fillStyle = '#ef4444';
      g.beginPath();
      g.arc(ep.x, ep.y, 5 * scale, 0, Math.PI * 2);
      g.fill();
    }

    // Testing/debug marker: always show the live entity position as a red dot.
    if (entityPosition) {
      const ep = toMap(entityPosition.x, entityPosition.z, s);
      g.fillStyle = '#dc2626';
      g.beginPath();
      g.arc(ep.x, ep.y, 5 * scale, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fecaca';
      g.beginPath();
      g.arc(ep.x, ep.y, 2 * scale, 0, Math.PI * 2);
      g.fill();
    }

    // Fog of war hides unexplored cells while preserving the paper map underneath.
    const cellMeters = 12;
    for (let x = -half; x < half; x += cellMeters) for (let z = -half; z < half; z += cellMeters) {
      const id = `${Math.floor((x + half) / cellMeters)},${Math.floor((z + half) / cellMeters)}`;
      if (revealed.has(id)) continue;
      const a = toMap(x, z, s), b = toMap(x + cellMeters, z + cellMeters, s);
      g.fillStyle = expanded ? 'rgba(42,38,31,0.87)' : 'rgba(7,8,10,0.92)';
      g.fillRect(a.x, a.y, b.x - a.x + 1, b.y - a.y + 1);
    }

    // Solved puzzle ticks.
    const tick = (x: number, z: number, reward: string) => {
      if (!solved.has(reward)) return;
      const q = toMap(x, z, s); g.strokeStyle = '#27834c'; g.lineWidth = 2.5 * scale;
      g.beginPath(); g.moveTo(q.x - 4 * scale, q.y); g.lineTo(q.x - scale, q.y + 4 * scale); g.lineTo(q.x + 5 * scale, q.y - 5 * scale); g.stroke();
    };
    tick(-32, -26, 'hammer'); tick(34, -34, 'tunnel'); tick(32, 30, 'power'); tick(-36, 32, 'cctvAccess');
    landmark(0, half - 2, 'Exit gate', '#dc2626');

    const pp = toMap(playerPos.x, playerPos.z, s);
    // "YOU ARE HERE" arrow rotates with the player's facing.
    g.save(); g.translate(pp.x, pp.y); g.rotate(Math.atan2(-Math.sin(yaw), Math.cos(yaw)));
    g.fillStyle = '#f3c34e'; g.strokeStyle = '#20180e'; g.lineWidth = 1.6 * scale;
    g.beginPath(); g.moveTo(0, -10 * scale); g.lineTo(-6 * scale, 7 * scale); g.lineTo(0, 4 * scale); g.lineTo(6 * scale, 7 * scale); g.closePath(); g.fill(); g.stroke(); g.restore();
    if (expanded) {
      g.fillStyle = '#34281a'; g.font = `bold ${Math.max(10, 11 * scale)}px Georgia`; g.textAlign = 'center';
      g.fillText('YOU ARE HERE', pp.x, pp.y + 18 * scale);
    }
    const pulse = 0.7 + 0.3 * Math.sin(performance.now() * 0.008);
    g.fillStyle = `rgba(52, 211, 153, ${pulse})`;
    g.beginPath();
    g.arc(pp.x, pp.y, 5.5 * scale, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(pp.x, pp.y, 2.5 * scale, 0, Math.PI * 2);
    g.fill();

    // Compass N
    g.fillStyle = '#d6c7a8';
    g.font = `bold ${Math.round(10 * scale)}px Georgia, serif`;
    g.textAlign = 'center';
    g.fillText('N', mid, 12 * scale);
  }

  return {
    update(playerPos: Vec3, reveal: EnemyReveal | null, entityPosition?: Vec3, yaw = 0) {
      const cell = 12;
      const cx = Math.floor((playerPos.x + half) / cell), cz = Math.floor((playerPos.z + half) / cell);
      for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) {
        if (dx * dx + dz * dz <= 2) revealed.add(`${cx + dx},${cz + dz}`);
      }
      draw(playerPos, reveal, entityPosition, yaw);
    },
    setTrees(list: Array<{ x: number; z: number }>) {
      trees = list;
    },
    isExpanded: () => expanded,
    toggle() {
      expanded = !expanded;
      applyLayout();
    },
  };
}
