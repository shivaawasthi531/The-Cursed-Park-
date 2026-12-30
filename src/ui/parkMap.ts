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

  on('puzzleSolved', ({ reward }) => {
    if (reward === 'tunnel') tunnelDrained = true;
    if (reward === 'power') powerOn = true;
  });

  const wrap = document.createElement('div');
  wrap.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:8;pointer-events:none;' +
    'border:2px solid #8a7350;border-radius:8px;background:rgba(16,14,10,0.88);' +
    'box-shadow:0 8px 28px rgba(0,0,0,0.65);padding:6px;transition:all 0.18s ease;';

  const canvas = document.createElement('canvas');
  const caption = document.createElement('div');
  caption.style.cssText =
    'text-align:center;color:#d6c7a8;font:11px Georgia,serif;margin-top:4px;letter-spacing:0.04em;';
  wrap.append(canvas, caption);
  document.body.append(wrap);

  function applyLayout(): void {
    const size = expanded ? 360 : 156;
    canvas.width = size;
    canvas.height = size;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    if (expanded) {
      wrap.style.left = '50%';
      wrap.style.top = '50%';
      wrap.style.right = 'auto';
      wrap.style.bottom = 'auto';
      wrap.style.transform = 'translate(-50%, -50%)';
      caption.textContent = 'CURSED PARK MAP — Press M to lower';
    } else {
      wrap.style.left = 'auto';
      wrap.style.top = 'auto';
      wrap.style.right = '16px';
      wrap.style.bottom = '16px';
      wrap.style.transform = 'none';
      caption.textContent = 'Map [M]';
      // keep the small map off the right joystick on phones
      if (matchMedia('(pointer: coarse)').matches) {
        wrap.style.top = '44px';
        wrap.style.bottom = 'auto';
      }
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

  function draw(playerPos: Vec3, reveal: EnemyReveal | null, entityPosition?: Vec3): void {
    const s = canvas.width;
    const scale = s / 156;
    g.clearRect(0, 0, s, s);

    // Parchment-dark background
    g.fillStyle = '#1b1813';
    g.fillRect(0, 0, s, s);

    // Border & compass
    g.strokeStyle = '#5c4b34';
    g.lineWidth = 2;
    g.strokeRect(2, 2, s - 4, s - 4);

    // Central crossroad paths
    const mid = s / 2;
    g.fillStyle = '#3a3228';
    g.fillRect(mid - 3 * scale, 0, 6 * scale, s);
    g.fillRect(0, mid - 3 * scale, s, 6 * scale);

    // Side paths to the houses
    for (const q of SIDE_PATHS) {
      const a = toMap(q.x - q.w / 2, q.z - q.d / 2, s), k = s / (half * 2);
      g.fillRect(a.x, a.y, q.w * k, q.d * k);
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
        g.fillStyle = '#e7dcc2';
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

    // Player live marker (pulsing bright dot)
    const pp = toMap(playerPos.x, playerPos.z, s);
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
    update: draw,
    isExpanded: () => expanded,
    toggle() {
      expanded = !expanded;
      applyLayout();
    },
  };
}