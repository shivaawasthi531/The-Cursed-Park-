import { emit } from '../shared/events';
import type { HideSpot, PlayerState } from '../shared/types';

export interface HidingCallbacks {
  onEnter?: (spot: HideSpot) => void;
  onExit?: (spot: HideSpot) => void;
  onDoorSound?: () => void;
}

/**
 * Enterable wardrobe hiding controller:
 * - Press `E` in front of a wardrobe to open its doors, step inside at standing
 *   slat-peek height, and automatically shut the doors behind you.
 * - While hidden inside, pressing `E` opens the doors, steps you back outside,
 *   and closes them behind you. Accidental WASD nudges do NOT eject you.
 */
export function createHiding(
  spots: HideSpot[],
  player: PlayerState,
  callbacks: HidingCallbacks = {},
) {
  let activeSpot: HideSpot | null = null;
  let closeTimer: number | null = null;

  const scheduleDoorClose = (spot: HideSpot, delayMs: number) => {
    if (closeTimer !== null) window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      closeTimer = null;
      spot.setDoorOpen?.(false);
    }, delayMs);
  };

  return (use: boolean): string => {
    if (player.hidden && activeSpot) {
      if (use) {
        const exiting = activeSpot;
        activeSpot = null;
        player.hidden = false;
        exiting.setDoorOpen?.(true);
        callbacks.onDoorSound?.();
        callbacks.onExit?.(exiting);
        emit('playerHidden', { hidden: false });
        scheduleDoorClose(exiting, 650);
        return '';
      }
      return 'Hidden inside wardrobe — Press E to open and exit';
    }

    const near = spots.find(s => Math.hypot(s.x - player.position.x, s.z - player.position.z) < 1.65);
    if (!near) return '';

    if (use) {
      activeSpot = near;
      player.hidden = true;
      near.setDoorOpen?.(true);
      callbacks.onDoorSound?.();
      callbacks.onEnter?.(near);
      emit('playerHidden', { hidden: true });
      // Swing doors shut shortly after stepping inside so you're genuinely enclosed.
      scheduleDoorClose(near, 380);
      return 'Hidden inside wardrobe — Press E to open and exit';
    }

    return 'Press E to enter and hide in wardrobe';
  };
}
