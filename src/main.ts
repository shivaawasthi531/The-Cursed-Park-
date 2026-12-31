import { startGame } from './core/game';
import { createLoading } from './ui/loading';

const loading = createLoading();
loading.intro.then(startGame).then(loading.done, (error) => {
  console.error(error);
  loading.fail();
});