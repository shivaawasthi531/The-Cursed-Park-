import { emit } from '../shared/events';
import type { HideSpot, PlayerState } from '../shared/types';

export function createHiding(spots: HideSpot[], player: PlayerState) {
  return (use: boolean, moving = false): string => {
    const near = spots.some(s => Math.hypot(s.x - player.position.x, s.z - player.position.z) < 1.65);
    if (player.hidden && moving) {
      player.hidden = false;
      emit('playerHidden', { hidden: false });
    } else if (use && (near || player.hidden)) {
      player.hidden = !player.hidden;
      emit('playerHidden', { hidden: player.hidden });
    }
    return player.hidden ? 'Hidden inside wardrobe. Press E or move to leave' : near ? 'Press E to hide in wardrobe' : '';
  };
}
