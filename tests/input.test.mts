import './environment.mts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Input } from '../src/core/input.ts';

test('WASD and arrow keys reach movement input without pointer lock', () => {
  const canvas = document.createElement('canvas');
  const start = document.createElement('button');
  Object.defineProperty(canvas, 'requestPointerLock', { value: () => Promise.resolve() });
  const input = new Input(canvas, start);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
  assert.equal(input.moveZ, -1);
  assert.ok(input.heldKeys().includes('KeyW'));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }));
  assert.equal(input.moveZ, 0);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight' }));
  assert.equal(input.moveX, 1);
});
