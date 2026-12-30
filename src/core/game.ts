/// <reference types="vite/client" />
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Input } from './input';
import { load, save, data } from './save';
import { Player } from '../player/controller';
import { createHiding } from '../player/hiding';
import { createInventory } from '../player/inventory';
import { createGardenShed } from '../puzzles/gardenShed';
import { createPumpHouse } from '../puzzles/pumpHouse';
import { createControlRoom } from '../puzzles/controlRoom';
import { createMirrorHouse } from '../puzzles/mirrorHouse';
import { createMap } from '../world/map';
import { createLighting } from '../world/lighting';
import { createRides, RIDE_POSITIONS } from '../world/rides';
import { createAudio, AUDIO_CONFIG } from '../audio/sound';
import { createParkMap } from '../ui/parkMap';
import { createTunnels } from '../world/tunnels';
import { createGates } from '../world/gates';
import { createSky } from '../world/sky';
import { createBats } from '../world/bats';
import { createHud } from '../ui/hud';
import { createMenu } from '../ui/menu';
import { createDiary } from '../ui/diary';
import { createStats } from '../ui/stats';
import { createJumpscare } from '../ui/jumpscare';
import { crazy } from '../platform/crazy';
import { createTestEnemy } from '../enemy/testEnemy';
import { createEnemy, onEnemyProximity } from '../enemy/brain';
import { createClock } from './clock';
import { emit, on } from '../shared/events';
import { createGrade, GRADE } from '../render/grade';

const TEST_ENEMY = false; // tuned M2 enemy AI active (flip true to fall back to testEnemy)

export async function startGame() {
  await RAPIER.init();
  await crazy.init();
  await load();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const stats = createStats(renderer, scene);
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 55);
  const grade = createGrade(renderer, scene, camera);
  onEnemyProximity(({ distance }) => {
    grade.setDanger(THREE.MathUtils.clamp(1 - distance / GRADE.dangerRange, 0, 1));
  });
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    grade.resize();
  });
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const map = createMap(scene, physics);
  const lighting = createLighting(scene);
  const sky = createSky(scene);
  const start = document.getElementById('start')!;
  const input = new Input(renderer.domElement, start);
  const player = new Player(physics, camera, input);
  const hiding = createHiding(map.hideSpots, player.state);
  const hud = createHud();
  const menu = createMenu();
  const diary = createDiary(scene);
  const inv = createInventory(hud.items);
  const shed = createGardenShed(scene);
  const pump = createPumpHouse(scene);
  const control = createControlRoom(scene);
  const mirror = createMirrorHouse(scene);
  const audio = createAudio();
  const parkMap = createParkMap();
  const rides = createRides(scene, {
    onSwingsStartle: () => audio.playSwingCreak(),
  });
  const tunnels = createTunnels(scene, physics, inv);
  const gates = createGates(inv, () => {
    const secret = data.pages.length === 4;
    if (secret) { data.hardMode = true; save(); }
    menu.end(secret ? 'The curse is broken' : 'You escaped… but someone is crying');
  });
  const bats = createBats(scene, camera);
  const scare = createJumpscare(scene, camera, renderer.domElement, audio.playJumpscare);
  const nightClock = createClock();
  const realEnemy = TEST_ENEMY ? null : createEnemy(scene, physics);
  const enemy = TEST_ENEMY ? createTestEnemy(scene) : realEnemy;
  on('playerCaught', () => menu.end('Caught'));
  on('timeUp', () => menu.end('The gates have vanished'));

  start.addEventListener('click', () => crazy.start());
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && !diary.open) menu.pause();
  });
  addEventListener('keydown', e => {
    if (start.style.display !== 'none' || menu.state.over) return;
    if (e.code === 'KeyJ' && !menu.state.paused) diary.toggle();
    if (e.code === 'KeyP') { document.exitPointerLock(); menu.pause(); }
    // test keys: friend ke events fake karne ke liye
    if (import.meta.env.DEV && e.code === 'KeyK') {
      emit('puzzleSolved', { reward: 'tunnel' });
      emit('puzzleSolved', { reward: 'masterKey' });
    }
    if (import.meta.env.DEV && e.code === 'KeyT') emit('timeUp', {});
    if (import.meta.env.DEV && e.code === 'KeyU') nightClock.jumpToHour(nightClock.getHour() + 1);
  });

  const clock = new THREE.Clock();
  const audioForward = new THREE.Vector3();
  camera.position.set(3, 1.65, 9);
  renderer.setAnimationLoop(() => {
    renderer.info.reset();
    stats.begin();
    const dt = Math.min(clock.getDelta(), 0.05);
    const use = input.takeUse();
    if (start.style.display === 'none' && !menu.state.paused && !menu.state.over && !diary.open) {
      nightClock.update(dt);
      const stuck = scare(dt, player.state.hidden);
      if (stuck) { input.lookX = input.lookY = 0; }
      else player.update(dt);
      const p = player.state.position;
      // no interaction while stuck
      const texts = stuck ? [] : [map.update(dt, p, use, realEnemy?.movement.getPosition()), shed(p, use), pump(p, use),
        control(p, use), mirror(p, use), rides(p, use), tunnels(p, use),
        gates(p, use), diary.update(dt, p, use), hiding(use)];
      hud.prompt(texts.find(t => t) ?? '');
      pump.update(dt);
      control.update(dt);
      mirror.update(dt, p);
      if (!stuck) enemy?.(dt, player.state); // enemy waits, so the scare is fair
      rides.update(dt, p, realEnemy?.movement.getPosition());
      const distToCarousel = Math.hypot(p.x - RIDE_POSITIONS.carousel.x, p.z - RIDE_POSITIONS.carousel.z);
      camera.getWorldDirection(audioForward);
      audio.update({
        carouselActive: rides.controller.isPowered(),
        carouselProximity: Math.max(0, 1 - distToCarousel / AUDIO_CONFIG.carouselMaxRange),
        trainRunning: rides.controller.isTrainRunning(),
      }, dt, {
        position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        forward: { x: audioForward.x, y: audioForward.y, z: audioForward.z },
        running: player.state.running,
        crouching: player.state.crouching,
        hidden: player.state.hidden,
      });
      const moving = !stuck && !player.state.hidden
        && (Math.abs(input.moveX) > 0.01 || Math.abs(input.moveZ) > 0.01);
      audio.setMovement(
        !moving ? 'idle'
          : player.state.crouching ? 'crouch'
          : player.state.running ? 'run'
          : 'walk',
      );
      parkMap.update(p, rides.controller.getLastEnemyReveal(), realEnemy?.movement.getPosition());
      bats(dt);
    } else {
      audio.setMovement('idle');
    }
    lighting.update(dt);
    sky(dt, camera.position);
    grade.render(dt);
    stats.end();
  });
}