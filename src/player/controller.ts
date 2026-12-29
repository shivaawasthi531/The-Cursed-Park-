import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../shared/config';
import { emit } from '../shared/events';
import type { PlayerState } from '../shared/types';
import type { Input } from '../core/input';

export class Player {
  state: PlayerState = { position: { x: 0, y: 0, z: 0 }, crouching: false, running: false, hidden: false };
  private body; private collider; private ctrl;
  private yaw = 0; private pitch = 0; private eye = CONFIG.eyeStand; private bob = 0;
  private stepDistance = CONFIG.stepLen.walk * 0.5; private stepStride = CONFIG.stepLen.walk;

  constructor(private physics: RAPIER.World, private camera: THREE.PerspectiveCamera, private input: Input) {
    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(CONFIG.spawn.x, 0.87, CONFIG.spawn.z));
    this.collider = physics.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), this.body);
    this.ctrl = physics.createCharacterController(0.02);
    camera.rotation.order = 'YXZ';
  }

  update(dt: number) {
    const i = this.input, s = this.state;
    this.yaw -= i.lookX * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - i.lookY * 0.0022, -1.4, 1.4);
    i.lookX = i.lookY = 0;

    const dir = new THREE.Vector3(i.moveX, 0, i.moveZ);
    if (dir.length() > 1) dir.normalize();
    const moving = !s.hidden && dir.lengthSq() > 0.01;
    s.crouching = i.crouch;
    s.running = moving && i.run && !i.crouch;
    const speed = s.hidden ? 0 : s.crouching ? CONFIG.crouch : s.running ? CONFIG.run : CONFIG.walk;
    dir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw).multiplyScalar(speed * dt);
    this.ctrl.computeColliderMovement(this.collider, { x: dir.x, y: -0.05, z: dir.z });
    const m = this.ctrl.computedMovement(), t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    this.physics.timestep = dt;
    this.physics.step();

    const p = this.body.translation();
    s.position = { x: p.x, y: p.y, z: p.z };
    this.eye = THREE.MathUtils.damp(this.eye, s.crouching || s.hidden ? CONFIG.eyeCrouch : CONFIG.eyeStand, 10, dt);
    const mode = s.crouching ? 'crouch' : s.running ? 'run' : 'walk';
    const stride = CONFIG.stepLen[mode];
    const travelled = Math.hypot(m.x, m.z);
    if (moving && travelled > 0.0001) {
      if (this.stepStride !== stride) {
        this.stepDistance = this.stepDistance / this.stepStride * stride;
        this.stepStride = stride;
      }
      this.stepDistance += travelled;
      while (this.stepDistance >= stride) {
        this.stepDistance -= stride;
        emit('playerStep', { position: s.position, mode });
        emit('playerNoise', {
          position: s.position,
          loudness: mode === 'run' ? 1 : mode === 'crouch' ? 0.1 : 0.4,
        });
        this.bob = Math.PI * 1.5;
      }
      this.bob = (Math.PI * 1.5 + this.stepDistance / stride * Math.PI * 2) % (Math.PI * 2);
    } else {
      this.stepStride = stride;
      this.stepDistance = stride * 0.5;
      this.bob = Math.PI * 1.5;
    }
    this.camera.position.set(p.x, p.y - 0.87 + this.eye + (moving ? Math.sin(this.bob) * 0.035 : 0), p.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
