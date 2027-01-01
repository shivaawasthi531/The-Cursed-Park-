/// <reference types="vite/client" />
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Input } from './input';
import { load, save, data } from './save';
import { Player } from '../player/controller';
import { createHiding } from '../player/hiding';
import { createInventory, type HeldItem } from '../player/inventory';
import { createGardenShed } from '../puzzles/gardenShed';
import { createPumpHouse } from '../puzzles/pumpHouse';
import { createControlRoom } from '../puzzles/controlRoom';
import { createMirrorHouse } from '../puzzles/mirrorHouse';
import { createCctvRoom } from '../puzzles/cctvRoom';
import { createMap } from '../world/map';
import { createLighting } from '../world/lighting';
import { createParkMap } from '../ui/parkMap';
import { createGates } from '../world/gates';
import { createSky } from '../world/sky';
import { createHud } from '../ui/hud';
import { createHomeScreen } from '../ui/home';
import { createDayTransition } from '../ui/dayTransition';
import { createDaySystem, MAX_DAYS } from './daySystem';
import { createMenu } from '../ui/menu';
import { createDiary } from '../ui/diary';
import { createSubtitles } from '../ui/subtitles';
import { createStats } from '../ui/stats';
import { createJumpscare } from '../ui/jumpscare';
import { crazy } from '../platform/crazy';
import { createClock } from './clock';
import { emit, on } from '../shared/events';
import { createGrade, GRADE } from '../render/grade';
import { createDistanceCuller } from '../render/culler';
import { CONFIG, RIDE_POSITIONS } from '../shared/config';
import introVideoUrl from '../../WhatsApp Video 2027-01-01 at 1.44.28 PM.mp4';
import hiddenEndingUrl from '../../Hidden.mp4';
import successEndingUrl from '../../Success.mp4';
import failedEndingUrl from '../../Failed.mp4';

const TEST_ENEMY = false; // tuned M2 enemy AI active (flip true to fall back to testEnemy)

export async function startGame() {
  await RAPIER.init();
  await Promise.race([
    crazy.init(),
    new Promise<void>(resolve => window.setTimeout(resolve, 2000)),
  ]);
  await load();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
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
  // Keep far plane tight (58m keeps sky moon/stars visible at 50m while cutting far world draws).
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 58);
  scene.add(camera);
  const grade = createGrade(renderer, scene, camera);
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    grade.resize();
  });
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const map = createMap(scene, physics);
  physics.step();
  const staticOnly = (collider: RAPIER.Collider) => collider.parent() === null || collider.parent()?.isFixed() === true;
  const spawnPosition = { x: CONFIG.spawn.x, y: 0.87, z: CONFIG.spawn.z };
  const spawnRotation = { x: 0, y: 0, z: 0, w: 1 };
  const overlap = physics.intersectionWithShape(
    spawnPosition, spawnRotation, new RAPIER.Capsule(0.5, 0.35),
    undefined, undefined, undefined, undefined, staticOnly,
  );
  const nearby: number[] = [];
  physics.intersectionsWithShape(
    { x: CONFIG.spawn.x, y: 0.86, z: CONFIG.spawn.z }, spawnRotation,
    new RAPIER.Cuboid(1.35, 0.8, 1.35), collider => { nearby.push(collider.handle); return false; },
    undefined, undefined, undefined, undefined, staticOnly,
  );
  if (overlap || nearby.length) {
    console.warn(`[player] Spawn clearance warning: overlap=${Boolean(overlap)}, static colliders within 1 m=${nearby.length}`);
  }
  const lighting = createLighting(scene);
  const sky = createSky(scene);
  const culler = createDistanceCuller(scene, { maxDistance: CONFIG.renderDistance });
  renderer.render(scene, camera);
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  const [rideModule, audioModule, enemyModule, testEnemyModule] = await Promise.all([
    import('../world/rides'), import('../audio/sound'), import('../enemy/brain'), import('../enemy/testEnemy'),
  ]);
  const { createRides } = rideModule;
  const { createAudio, AUDIO_CONFIG } = audioModule;
  const { createEnemy, onEnemyProximity } = enemyModule;
  const { createTestEnemy } = testEnemyModule;
  let lastEnemyDanger = 0;
  onEnemyProximity(({ distance }) => {
    const danger = THREE.MathUtils.clamp(1 - distance / GRADE.dangerRange, 0, 1);
    lastEnemyDanger = danger;
    grade.setDanger(danger);
    player?.setEncounterDanger(danger);
  });
  const start = document.getElementById('start')!;
  const home = createHomeScreen(start);
  const daySystem = createDaySystem();
  const dayTransition = createDayTransition();
  const input = new Input(renderer.domElement, home.playButton);
  const hud = createHud();
  hud.setDay(daySystem.getDay(), daySystem.getLives(), MAX_DAYS);
  let player: Player | undefined;
  let inv!: ReturnType<typeof createInventory>;
  inv = createInventory((items, selected) => {
    hud.items(items, selected, item => inv.select(item));
    player?.setHeldItem(selected);
    daySystem.recordInventory(items, selected);
  });
  player = new Player(physics, camera, input);
  player.setHeldItem(inv.selected());
  const audio = createAudio();
  const hiding = createHiding(map.hideSpots, player.state, {
    onEnter: spot => {
      if (spot.insideX !== undefined && spot.insideZ !== undefined) {
        player?.enterWardrobe(spot.insideX, spot.insideZ, spot.facingYaw ?? 0);
      }
    },
    onExit: spot => {
      player?.exitWardrobe(spot.x, spot.z);
    },
    onDoorSound: () => audio.playDoorCreak(),
  });
  const menu = createMenu();
  const diary = createDiary(scene);
  const subtitles = createSubtitles();
  const shed = createGardenShed(scene);
  const pump = createPumpHouse(scene);
  const control = createControlRoom(scene);
  const mirror = createMirrorHouse(scene);
  const cctv = createCctvRoom(scene, renderer);
  const parkMap = createParkMap();
  parkMap.setTrees(map.treePositions);
  const rides = createRides(scene, {
    onSwingsStartle: () => audio.playSwingCreak(),
  });
  const playFullscreenVideo = (src: string, onDone: () => void, muteGameAudio = false) => {
    document.exitPointerLock();
    if (muteGameAudio) audio.setMuted(true);

    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:30000;background:#000;display:flex;align-items:center;justify-content:center;';
    const video = document.createElement('video');
    video.src = src;
    video.playsInline = true;
    video.style.cssText = 'width:100%;height:100%;object-fit:cover;background:#000;';
    overlay.appendChild(video);
    document.body.appendChild(overlay);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      video.pause();
      overlay.remove();
      if (muteGameAudio) audio.setMuted(false);
      onDone();
    };

    video.addEventListener('ended', finish, { once: true });
    video.addEventListener('error', finish, { once: true });
    void video.play().catch(finish);
  };

  let endingPlaying = false;
  const gates = createGates(scene, physics, inv, () => {
    if (endingPlaying || menu.state.over) return;
    endingPlaying = true;
    const secret = data.pages.length === 4;
    if (secret) { data.hardMode = true; save(); }
    const escapedDay = daySystem.getDay();
    daySystem.endRun();
    playFullscreenVideo(
      secret ? hiddenEndingUrl : successEndingUrl,
      () => {
        endingPlaying = false;
        menu.end(
          secret ? 'The curse is broken' : 'You escaped… but someone is crying',
          `Escaped on Day ${escapedDay} of ${MAX_DAYS}. Temporary run progress has been cleared.`,
          () => daySystem.endRun(),
        );
      },
      true,
    );
  }, () => audio.playWoodCrack());
  const scare = createJumpscare(scene, camera, renderer.domElement, audio.playJumpscare);
  const nightClock = createClock();
  const realEnemy = TEST_ENEMY ? null : createEnemy(scene, physics, {
    canEnterHouse: houseIndex => houseIndex !== 4 || map.isCctvUnlocked(),
  });
  const enemy = TEST_ENEMY ? createTestEnemy(scene) : realEnemy;
  let enemiesDisabled = false;
  let handlingCaught = false;
  let gameStarted = false;

  on('puzzleSolved', ({ reward }) => daySystem.recordReward(reward));
  on('clueFound', ({ id, text }) => daySystem.recordClue(id, text));
  on('cctvAlert', ({ active, position }) => {
    if (!active) return;
    realEnemy?.brain.alertTo(position, 'CCTV camera spotted player');
  });

  const endWithGameOver = (title: string, subtitle: string) => {
    if (endingPlaying || menu.state.over) return;
    endingPlaying = true;
    daySystem.endRun();
    playFullscreenVideo(
      failedEndingUrl,
      () => {
        endingPlaying = false;
        menu.end(title, subtitle, () => daySystem.endRun());
      },
      true,
    );
  };

  on('playerCaught', () => {
    if (handlingCaught || menu.state.over || !gameStarted) return;
    handlingCaught = true;
    const caughtHour = nightClock.getHourFloat();
    const caughtTimeText = nightClock.getFormattedTime();
    daySystem.recordPages(data.pages);
    const outcome = daySystem.handleCaught(caughtHour, nightClock.isTimeUp());

    if (outcome.action === 'gameOver') {
      window.setTimeout(() => {
        handlingCaught = false;
        if (outcome.reason === 'after4am') {
          endWithGameOver(
            'Caught Past 4 A.M.',
            `Caught at ${caughtTimeText}. After 4:00 A.M. all ends — no Day ${Math.min(MAX_DAYS, daySystem.getDay() + 1)} awaits. Temporary progress cleared.`,
          );
        } else {
          endWithGameOver(
            'No Lives Left',
            `You fell on Day ${MAX_DAYS}. All 3 lives are gone and temporary progress has been cleared.`,
          );
        }
      }, 920);
      return;
    }

    // Caught between 12:00 a.m. and 4:00 a.m. — advance to Day 2 / Day 3 with progress saved temporarily.
    window.setTimeout(() => {
      void dayTransition.showDay(
        outcome.nextDay,
        outcome.livesRemaining,
        () => {
          player?.resetForNextDay(CONFIG.spawn);
          nightClock.reset();
          hud.setClock(nightClock.getFormattedTime(), false);
          hud.setDay(outcome.nextDay, outcome.livesRemaining, MAX_DAYS);
          lastEnemyDanger = 0;
          grade.setDanger(0);
          lighting.setHour(0);
          realEnemy?.brain.setEvilHour(false);
          realEnemy?.brain.reset();
          input.lookX = input.lookY = 0;
        },
        () => {
          handlingCaught = false;
          subtitles.say(
            outcome.nextDay === MAX_DAYS
              ? `DAY ${outcome.nextDay} — Final night. Your progress is still here.`
              : `DAY ${outcome.nextDay} — You woke up at 12:00 a.m. Progress preserved.`,
            3.8,
            outcome.nextDay === MAX_DAYS ? '#ff6464' : '#f4d278',
          );
          input.requestMouseLockWithRetry();
        },
      );
    }, 920);
  });

  on('timeUp', () => {
    if (menu.state.over || !gameStarted) return;
    endWithGameOver(
      'The Gates Have Vanished',
      '4:00 A.M. has arrived. No further days remain — all temporary progress has been cleared.',
    );
  });

  home.playButton.addEventListener('click', () => {
    if (gameStarted || dayTransition.isActive()) return;
    home.hideImmediate();
    playFullscreenVideo(introVideoUrl, () => {
      crazy.start();
      daySystem.startFreshRun();
      hud.setDay(1, MAX_DAYS, MAX_DAYS);
      hud.setClock('12:00 a.m.', false);
      void dayTransition.showStartSequence(
        1,
        MAX_DAYS,
        () => {
          // Hide the home screen only once solid black fully covers the viewport.
          home.hideImmediate();
        },
        () => {
          // Start live gameplay while still behind solid black so the stuck screen never appears.
          gameStarted = true;
          subtitles.playIntro();
          input.requestMouseLockWithRetry();
        },
      );
    });
  }, { once: true });

  addEventListener('keydown', e => {
    if (!gameStarted || start.style.display !== 'none' || menu.state.over || dayTransition.isBlocking() || handlingCaught) return;
    if (import.meta.env.DEV && e.code === 'F3') { debug.hidden = !debug.hidden; e.preventDefault(); }
    if (e.code === 'KeyJ' && !menu.state.paused) {
      diary.toggle();
      if (diary.open) document.exitPointerLock();
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (e.code === 'Escape' && diary.open) { diary.close(); return; }
      if (e.code === 'KeyP') document.exitPointerLock();
      menu.pause(() => input.requestMouseLockWithRetry());
    }
    // test keys: friend ke events fake karne ke liye
    if (import.meta.env.DEV && e.code === 'KeyK') {
      emit('puzzleSolved', { reward: 'hammer' });
      emit('puzzleSolved', { reward: 'tunnel' });
      emit('puzzleSolved', { reward: 'power' });
      emit('puzzleSolved', { reward: 'cctvAccess' });
      emit('puzzleSolved', { reward: 'masterKey' });
    }
    if (import.meta.env.DEV && e.code === 'KeyT') emit('timeUp', {});
    if (import.meta.env.DEV && e.code === 'KeyU') nightClock.jumpToHour(nightClock.getHour() + 1);
    if (import.meta.env.DEV && e.code === 'F1') player?.teleport({ x: 3, z: 10 });
    if (import.meta.env.DEV && e.code === 'F2') player?.teleport({ x: 34, z: -30 });
    if (import.meta.env.DEV && e.code === 'F4') player?.teleport({ x: 32, z: 26 });
    if (import.meta.env.DEV && e.code === 'F5') player?.teleport({ x: -36, z: 27 });
    if (import.meta.env.DEV && e.code === 'F6') player?.teleport({ x: -14, z: -43 });
    if (import.meta.env.DEV && e.code === 'F7') player?.teleport({ x: 0, z: CONFIG.park - 3 });
    if (import.meta.env.DEV && e.code === 'F9') {
      enemiesDisabled = !enemiesDisabled;
      if (realEnemy) realEnemy.mesh.visible = !enemiesDisabled;
      if (enemiesDisabled) grade.setDanger(0);
    }
  });

  const clock = new THREE.Clock();
  const audioForward = new THREE.Vector3();
  const droppedItems: Array<{ item: HeldItem; body: RAPIER.RigidBody; mesh: THREE.Mesh }> = [];
  const dropColors: Record<HeldItem, number> = {
    torch: 0x3b4252,
    hammer: 0x8b6a48,
    masterKey: 0xd8b354,
    note: 0xe8ddb8,
  };
  const spawnDroppedItem = (item: HeldItem) => {
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();
    const pos = {
      x: player!.state.position.x + forward.x * 0.85,
      y: 0.9,
      z: player!.state.position.z + forward.z * 0.85,
    };
    const body = physics.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setLinearDamping(0.4)
        .setAngularDamping(0.6),
    );
    physics.createCollider(RAPIER.ColliderDesc.cuboid(0.14, 0.09, 0.14).setDensity(1.1).setFriction(0.8), body);
    body.applyImpulse({ x: forward.x * 1.4, y: 0.55, z: forward.z * 1.4 }, true);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, 0.28),
      new THREE.MeshStandardMaterial({ color: dropColors[item], roughness: 0.55, metalness: item === 'masterKey' ? 0.65 : 0.15 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(pos.x, pos.y, pos.z);
    scene.add(mesh);
    droppedItems.push({ item, body, mesh });
  };
  const debug = document.createElement('pre');
  debug.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:20000;margin:0;padding:10px;background:#000e;color:#9f9;font:12px/1.45 monospace;white-space:pre-wrap;pointer-events:none;max-width:48vw';
  debug.hidden = true;
  document.body.append(debug);
  let lastException = 'none';
  let currentStuck = false;
  const disabledSubsystems = new Set<string>();
  const safe = <T>(name: string, task: () => T, fallback: T): T => {
    if (disabledSubsystems.has(name)) return fallback;
    try { return task(); }
    catch (error) {
      disabledSubsystems.add(name);
      lastException = `${name}: ${error instanceof Error ? error.stack ?? error.message : String(error)}`;
      console.error(`[game] Disabled failing subsystem: ${name}`, error);
      return fallback;
    }
  };
  if (import.meta.env.DEV) {
    window.addEventListener('error', event => { lastException = event.error?.stack ?? event.message; });
    window.addEventListener('unhandledrejection', event => { lastException = String(event.reason?.stack ?? event.reason); });
  }
  camera.position.set(CONFIG.spawn.x, 1.65, CONFIG.spawn.z);
  parkMap.update(player.state.position, rides.controller.getLastEnemyReveal(), realEnemy?.movement.getPosition(), 0);
  renderer.setAnimationLoop(() => {
    try {
    renderer.info.reset();
    stats.begin();
    const dt = Math.min(clock.getDelta(), 0.05);
    const use = input.takeUse();
    if (use) player?.useHeldItem();
    if (input.takeDrop() && gameStarted && !dayTransition.isBlocking() && !handlingCaught && start.style.display === 'none' && !menu.state.paused && !menu.state.over && !diary.open) {
      const dropped = inv.drop();
      if (dropped) spawnDroppedItem(dropped);
    }
    currentStuck = false;
    if (dayTransition.isBlocking() || handlingCaught) {
      input.lookX = input.lookY = 0;
    }
    if (gameStarted && !dayTransition.isBlocking() && !handlingCaught && start.style.display === 'none' && !menu.state.paused && !menu.state.over && !diary.open) {
      safe('clock', () => nightClock.update(dt), undefined);
      const evil = nightClock.isEvilHour();
      hud.setClock(nightClock.getFormattedTime(), evil);
      hud.stamina(player.getStamina(), player.isExhausted());
      if (evil && !enemiesDisabled) {
        const pulse = 0.28 + 0.16 * (0.5 + 0.5 * Math.sin(performance.now() * 0.005));
        grade.setDanger(Math.max(lastEnemyDanger, pulse));
      }
      const stuck = safe('jumpscare', () => scare(dt, player.state.hidden), false);
      currentStuck = stuck;
      if (stuck) { input.lookX = input.lookY = 0; }
      else safe('player', () => player.update(dt), undefined);
      const p = player.state.position;
      // no interaction while stuck
      const enemyPositions = realEnemy ? [realEnemy.movement.getPosition()] : [];
      const texts = stuck ? [] : [
        safe('map', () => map.update(dt, p, use, realEnemy?.movement.getPosition(), enemyPositions, audio.playDoorCreak), ''),
        safe('shed puzzle', () => shed(p, use), ''), safe('pump puzzle', () => pump(p, use), ''),
        safe('control puzzle', () => control(p, use), ''), safe('mirror puzzle', () => mirror(p, use), ''),
        safe('CCTV room', () => cctv(p, use), ''), safe('rides interaction', () => rides(p, use), ''),
        safe('gate interaction', () => gates(p, use), ''),
        safe('diary', () => diary.update(dt, p, use), ''),
        safe('dropped items', () => {
          for (let idx = droppedItems.length - 1; idx >= 0; idx -= 1) {
            const entry = droppedItems[idx];
            const pos = entry.body.translation();
            if (Math.hypot(pos.x - p.x, pos.z - p.z) < 1.5) {
              if (use) {
                inv.pickup(entry.item);
                scene.remove(entry.mesh);
                physics.removeRigidBody(entry.body);
                droppedItems.splice(idx, 1);
                return '';
              }
              return `Press E to pick up ${entry.item === 'masterKey' ? 'master key' : entry.item}`;
            }
          }
          return '';
        }, ''),
        safe('hiding', () => hiding(use), ''),
      ];
      const riding = rides.controller.isRidingFerris();
      hud.prompt(
        stuck ? ''
          : enemiesDisabled && !riding ? `${texts.find(t => t) ?? ''} [DEV: Enemies OFF — F9]`.trim()
          : texts.find(t => t) ?? input.pointerHint(),
      );
      if (riding) {
        const seat = rides.getSeatWorld();
        camera.position.set(seat.x, seat.y, seat.z);
      }
      safe('pump visuals', () => pump.update(dt), undefined);
      safe('control visuals', () => control.update(dt), undefined);
      safe('mirror visuals', () => mirror.update(dt, p), undefined);
      if (!stuck && !enemiesDisabled) {
        safe('entity AI', () => enemy?.(dt, player.state), undefined);
      }
      safe('rides update', () => rides.update(dt, p, realEnemy?.movement.getPosition()), undefined);
      const distToCarousel = Math.hypot(p.x - RIDE_POSITIONS.carousel.x, p.z - RIDE_POSITIONS.carousel.z);
      camera.getWorldDirection(audioForward);
      safe('audio update', () => audio.update({
        carouselActive: rides.controller.isPowered(),
        carouselProximity: Math.max(0, 1 - distToCarousel / AUDIO_CONFIG.carouselMaxRange),
        trainRunning: rides.controller.isTrainRunning(),
      }, dt, {
        position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        forward: { x: audioForward.x, y: audioForward.y, z: audioForward.z },
        running: player.state.running,
        crouching: player.state.crouching,
        hidden: player.state.hidden,
      }), undefined);
      const moving = !stuck && !player.state.hidden
        && (Math.abs(input.moveX) > 0.01 || Math.abs(input.moveZ) > 0.01);
      safe('audio movement', () => audio.setMovement(
        !moving ? 'idle'
          : player.state.crouching ? 'crouch'
          : player.state.running ? 'run'
          : 'walk',
      ), undefined);
      safe('audio entity', () => {
        if (!realEnemy || enemiesDisabled) {
          audio.setEntityAudio(Infinity, false, dt);
          return;
        }
        const ep = realEnemy.movement.getPosition();
        const dist = Math.hypot(ep.x - p.x, ep.z - p.z);
        const sense = realEnemy.brain.getLastSense();
        const seesPlayer = Boolean((sense?.canSeePlayer && !sense.playerHidden) || realEnemy.brain.getState() === 'chase');
        audio.setEntityAudio(dist, seesPlayer, dt);
      }, undefined);
      safe('park map', () => parkMap.update(p, rides.controller.getLastEnemyReveal(), realEnemy?.movement.getPosition(), camera.rotation.y), undefined);
      // Only run the expensive CCTV offscreen render pass when near the CCTV room!
      const nearCctv = Math.hypot(p.x - CONFIG.houses[4].x, p.z - CONFIG.houses[4].z) < 16;
      if (nearCctv) safe('CCTV render', () => cctv.update(dt, p), undefined);
      safe('gate physics', () => gates.update(dt), undefined);
    } else {
      safe('audio idle', () => audio.setMovement('idle'), undefined);
      safe('audio entity idle', () => audio.setEntityAudio(Infinity, false, dt), undefined);
    }
    for (const entry of droppedItems) {
      const pos = entry.body.translation();
      const rot = entry.body.rotation();
      entry.mesh.position.set(pos.x, pos.y, pos.z);
      entry.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    }
    safe('lighting', () => lighting.update(dt), undefined);
    safe('subtitles', () => subtitles.update(dt), undefined);
    safe('sky', () => sky(dt, camera.position), undefined);
    safe('distance culler', () => culler.update(camera.position), undefined);
    safe('grade render', () => grade.render(dt), undefined);
    safe('stats', () => stats.end(), undefined);
    if (import.meta.env.DEV && !debug.hidden) {
      const p = player?.state.position;
      debug.textContent = [
        `held: ${input.heldKeys().join(', ') || '(none)'}`,
        `move: x=${input.moveX.toFixed(1)} z=${input.moveZ.toFixed(1)}`,
        `pointerLock: ${document.pointerLockElement ? 'yes' : 'no'}`,
        `paused=${menu.state.paused} over=${menu.state.over} diary=${diary.open}`,
        `hidden=${player?.state.hidden ?? false} stuck=${currentStuck}`,
        `player: x=${p?.x.toFixed(2)} y=${p?.y.toFixed(2)} z=${p?.z.toFixed(2)}`,
        player?.movementDebug() ?? 'actual movement: n/a',
        `culler: vis=${culler.getStats().visible} culled=${culler.getStats().culled} (${CONFIG.renderDistance}m)`,
        `last exception: ${lastException}`,
      ].join('\n');
    }
    } catch (error) {
      lastException = `animation loop: ${error instanceof Error ? error.stack ?? error.message : String(error)}`;
      console.error('[game] Animation frame recovered after exception', error);
      try { grade.render(0); } catch { /* keep the next frame alive */ }
      try { stats.end(); } catch { /* diagnostics are optional */ }
    }
  });
}
