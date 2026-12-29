import { emit } from '../shared/events';
import type { HideSpot, PlayerState } from '../shared/types';

export function createHiding(spots: HideSpot[], player: PlayerState) {
  return (use: boolean): string => {
    const near = spots.some(s => Math.hypot(s.x + 1.6 - player.position.x, s.z - player.position.z) < 1.8);
    if (use && (near || player.hidden)) {
      player.hidden = !player.hidden;
      emit('playerHidden', { hidden: player.hidden });
    }
    return player.hidden ? 'Press E to come out' : near ? 'Press E to hide' : '';
  };
}
