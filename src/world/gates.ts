import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { emit, on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { CONFIG } from '../shared/config';
import { loadModel } from './models';

interface GateLeaf {
  body: RAPIER.RigidBody;
  visual: THREE.Group;
  lock: THREE.Group;
}
interface Board {
  body: RAPIER.RigidBody;
  joint: RAPIER.ImpulseJoint;
  mesh: THREE.Mesh;
}

export function createGates(
  scene: THREE.Scene,
  physics: RAPIER.World,
  inv: { has(item: string): boolean; isEquipped(item: string): boolean; use(item: string, target?: string): boolean },
  escaped: () => void,
  onWoodCrack?: () => void,
) {
  const gates: GateLeaf[] = [];
  const boards: Board[] = [];
  const wood = new THREE.MeshStandardMaterial({ color: 0x49331f, roughness: 0.96 });
  let planksBroken = false;
  let lockFitted = true;
  let unlocked = false;
  let escapeTriggered = false;
  const notedSteps = new Set<string>();
  const noteStep = (id: string, text: string) => {
    if (notedSteps.has(id)) return;
    notedSteps.add(id);
    emit('clueFound', { id, text });
  };

  for (const z of [-CONFIG.park, CONFIG.park]) {
    const inward = z < 0 ? 1 : -1;
    const body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 1.5, z)
      .setAngularDamping(3.5)
      .setLinearDamping(3.5));
    physics.createCollider(RAPIER.ColliderDesc.cuboid(2.4, 1.5, 0.12).setDensity(2.2).setFriction(0.86), body);
    const anchor = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(-2.4, 1.5, z));
    physics.createImpulseJoint(
      RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: -2.4, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }),
      anchor, body, true,
    );
    const visual = new THREE.Group();
    const gateModel = loadModel('gate_01', 3.2);
    gateModel.position.y = 0;
    visual.add(gateModel); visual.position.set(0, 0, z); scene.add(visual);
    const lock = loadModel('rusty_lock_free', 0.24);
    lock.position.set(0, 1.38, inward * 0.18);
    lock.visible = true;
    visual.add(lock);
    const chainMat = new THREE.MeshStandardMaterial({ color: 0x282522, metalness: 0.8, roughness: 0.6 });
    for (const x of [-1.5, 1.5]) {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 6, 12), chainMat);
      chain.position.set(x, 1.4, inward * 0.2); visual.add(chain);
    }
    gates.push({ body, visual, lock });

    for (const y of [0.72, 1.5, 2.28]) {
      const plankZ = z + inward * 0.18;
      const plankBody = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, y, plankZ)
        .setAngularDamping(0.5)
        .setLinearDamping(0.12));
      physics.createCollider(RAPIER.ColliderDesc.cuboid(2.1, 0.16, 0.07).setDensity(0.9).setFriction(0.84), plankBody);
      const joint = physics.createImpulseJoint(
        RAPIER.JointData.fixed({ x: 0, y: y - 1.5, z: inward * 0.18 }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }),
        body, plankBody, true,
      );
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 0.14), wood);
      mesh.position.set(0, y, plankZ); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
      boards.push({ body: plankBody, joint, mesh });
    }
  }

  const dustCount = 24;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustVelocity = Array.from({ length: dustCount }, () => new THREE.Vector3());
  const dustLife = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i += 1) dustPositions[i * 3 + 1] = -50;
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: 0xb7966c, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false }));
  dust.frustumCulled = false; scene.add(dust);
  let dustActive = false;

  const breakBoards = (position: Vec3) => {
    if (planksBroken) return;
    planksBroken = true;
    onWoodCrack?.();
    emit('playerNoise', { position, loudness: 1.35 });
    boards.forEach((board, index) => {
      physics.removeImpulseJoint(board.joint, true);
      board.body.applyImpulse({ x: (index % 3 - 1) * 1.1, y: -0.35, z: index % 2 ? 0.7 : -0.7 }, true);
      board.body.applyTorqueImpulse({ x: 0.2, y: (index % 2 ? 1 : -1) * 0.8, z: (index % 3 - 1) * 0.5 }, true);
    });
    dustActive = true;
    for (let i = 0; i < dustCount; i += 1) {
      const zBase = i < dustCount / 2 ? -CONFIG.park : CONFIG.park;
      dustPositions[i * 3] = (Math.random() - 0.5) * 3.6;
      dustPositions[i * 3 + 1] = 0.7 + Math.random() * 1.7;
      dustPositions[i * 3 + 2] = zBase + (Math.random() - 0.5) * 0.4;
      dustVelocity[i].set((Math.random() - 0.5) * 2.2, 0.5 + Math.random() * 1.8, (Math.random() - 0.5) * 1.4);
      dustLife[i] = 0.5 + Math.random() * 0.6;
    }
    dustGeometry.attributes.position.needsUpdate = true;
  };

  on('itemUsed', ({ item, target }) => {
    if (item === 'hammer' && target === 'gatePlanks') breakBoards({ x: 0, y: 1.2, z: CONFIG.park - 1.4 });
    if (item === 'lock' && target === 'gateLock' && planksBroken) {
      lockFitted = true;
      gates.forEach(gate => { gate.lock.visible = true; });
    }
    if (item === 'masterKey' && target === 'gateLock' && lockFitted && planksBroken) {
      unlocked = true;
      for (const gate of gates) {
        gate.lock.visible = false;
        gate.body.setAngularDamping(0.6);
        gate.body.applyTorqueImpulse({ x: 0, y: 7.5, z: 0 }, true);
        gate.body.setAngvel({ x: 0, y: 4.5, z: 0 }, true);
      }
    }
  });

  const interact = (p: Vec3, use: boolean): string => {
    const gate = gates.find(candidate => Math.abs(p.x) < 3.4 && Math.abs(Math.abs(candidate.visual.position.z) - Math.abs(p.z)) < 3.2);
    if (!gate) return '';
    if (!planksBroken) {
      noteStep('gate-step-1', 'Gate step 1: Break the wooden planks across the exit gate with the hammer.');
      if (!inv.has('hammer')) return 'The gate is boarded up. You need a hammer.';
      if (!inv.isEquipped('hammer')) return 'Equip the hammer to break the planks.';
      if (use) inv.use('hammer', 'gatePlanks');
      return 'Press E with the hammer to break the planks.';
    }
    if (!lockFitted) {
      noteStep('gate-step-2', 'Gate step 2: Find the door lock inside the drained brick tunnel and fit it to the gate.');
      if (!inv.has('lock')) return 'The lock slot is empty. Find the lock in the tunnel.';
      if (!inv.isEquipped('lock')) return 'Equip the lock to fit it to the gate.';
      if (use) inv.use('lock', 'gateLock');
      return 'Press E with the lock equipped to fit it.';
    }
    if (!unlocked) {
      noteStep('gate-step-3', 'Gate step 3: Take the master key from the CCTV room cabinet to unlock the gate.');
      if (!inv.has('masterKey')) return 'The gate is locked. Find the master key in the CCTV room.';
      if (!inv.isEquipped('masterKey')) return 'Equip the master key to unlock the gate.';
      if (use) inv.use('masterKey', 'gateLock');
      return 'Press E with the master key to unlock the gate.';
    }
    return 'The gate is swinging open…';
  };

  const update = (dt = 1 / 60): void => {
    for (const gate of gates) {
      const pos = gate.body.translation(), rot = gate.body.rotation();
      gate.visual.position.set(pos.x, pos.y - 1.5, pos.z);
      gate.visual.rotation.y = Math.atan2(2 * (rot.w * rot.y + rot.x * rot.z), 1 - 2 * (rot.y * rot.y + rot.z * rot.z));
      const angle = Math.abs(gate.visual.rotation.y);
      if (unlocked && !escapeTriggered && angle > 0.32) {
        escapeTriggered = true;
        escaped();
      }
    }
    for (const board of boards) {
      const pos = board.body.translation(), rot = board.body.rotation();
      board.mesh.position.set(pos.x, pos.y, pos.z);
      board.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    }
    if (dustActive) {
      const positions = dustGeometry.attributes.position as THREE.BufferAttribute;
      let alive = false;
      for (let i = 0; i < dustCount; i += 1) {
        if (dustLife[i] <= 0) { positions.setY(i, -50); continue; }
        alive = true; dustLife[i] -= dt; dustVelocity[i].y -= 4 * dt;
        positions.setXYZ(i, positions.getX(i) + dustVelocity[i].x * dt, positions.getY(i) + dustVelocity[i].y * dt, positions.getZ(i) + dustVelocity[i].z * dt);
      }
      positions.needsUpdate = true;
      if (!alive) dustActive = false;
    }
  };
  const unlockAll = (): void => {
    breakBoards({ x: 0, y: 1.2, z: CONFIG.park });
    lockFitted = true;
    gates.forEach(gate => { gate.lock.visible = true; });
    if (!unlocked) {
      unlocked = true;
      for (const gate of gates) {
        gate.body.setAngularDamping(0.6);
        gate.body.applyTorqueImpulse({ x: 0, y: 7.5, z: 0 }, true);
        gate.body.setAngvel({ x: 0, y: 4.5, z: 0 }, true);
      }
    }
  };
  return Object.assign(interact, { update, isUnlocked: () => unlocked, unlockAll });
}
