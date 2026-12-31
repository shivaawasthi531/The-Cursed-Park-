import './environment.mts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInventory } from '../src/player/inventory.ts';
import { emit, on } from '../src/shared/events.ts';
import { PumpValvePuzzle } from '../src/puzzles/pumpHouse.ts';
import { createGates } from '../src/world/gates.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

test('targeted item use and pump reward keep the escape chain wired', async () => {
  await RAPIER.init();
  const inventory = createInventory(() => {});
  const used: Array<{ item: string; target?: string }> = [];
  const rewards: string[] = [];
  on('itemUsed', event => used.push(event));
  on('puzzleSolved', event => rewards.push(event.reward));
  emit('puzzleSolved', { reward: 'hammer' });
  emit('puzzleSolved', { reward: 'lock' });
  assert.equal(inventory.held(), 'lock');
  assert.equal(inventory.equip('lock'), undefined);
  inventory.equip('hammer');
  assert.equal(inventory.use('hammer', 'tunnelBoards'), true);
  assert.deepEqual(used.at(-1), { item: 'hammer', target: 'tunnelBoards' });
  const puzzle = new PumpValvePuzzle({ solution: [2, 0, 3, 1] });
  for (const valve of puzzle.solution) puzzle.interact(valve);
  assert.equal(puzzle.isSolved(), true);
  assert.ok(rewards.includes('tunnel'));
  emit('puzzleSolved', { reward: 'power' });
  emit('puzzleSolved', { reward: 'masterKey' });
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  let escaped = false;
  const previousWarn = console.warn;
  console.warn = () => {};
  const gates = createGates(new THREE.Scene(), world, inventory, () => { escaped = true; });
  await new Promise(resolve => setTimeout(resolve, 0));
  console.warn = previousWarn;
  const atGate = { x: 0, y: 1, z: 68 };
  inventory.equip('hammer'); gates(atGate, true);
  assert.ok(used.some(event => event.target === 'gatePlanks'));
  for (let i = 0; i < 90; i++) { world.timestep = 1 / 60; world.step(); gates.update(); }
  inventory.equip('lock'); gates(atGate, true);
  assert.ok(used.some(event => event.target === 'gateLock' && event.item === 'lock'));
  inventory.equip('masterKey'); gates(atGate, true);
  assert.ok(used.some(event => event.target === 'gateLock' && event.item === 'masterKey'));
  for (let i = 0; i < 600; i++) { world.timestep = 1 / 60; world.step(); gates.update(); }
  assert.equal(escaped, true);
  world.free();
});
