import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../shared/config';
import { emit, on } from '../shared/events';
import type { PlayerState } from '../shared/types';
import type { Input } from '../core/input';
import { loadModel } from '../world/models';
import type { HeldItem } from './inventory';

export class Player {
  state: PlayerState = { position: { x: 0, y: 0, z: 0 }, crouching: false, running: false, hidden: false };
  private body; private collider; private ctrl;
  private yaw = 0; private pitch = 0; private eye = CONFIG.eyeStand; private bob = 0;
  private hideBaseYaw: number | null = null;
  private stepDistance = CONFIG.stepLen.walk * 0.5; private stepStride = CONFIG.stepLen.walk;
  private flashlight: THREE.SpotLight;
  private beam: THREE.Mesh;
  private torchModel: THREE.Group;
  private torchGlow: THREE.Mesh | null = null;
  private heldModel: THREE.Group;
  private heldModels = new Map<HeldItem, THREE.Group>();
  private heldItem: HeldItem = 'torch';
  private swingRemaining = 0;
  private switchAnim = 0;
  private torchOn = true;
  private elapsed = 0;
  private accumulator = 0;
  private gravityVelocity = 0;
  private grounded = true;
  private encounterDanger = 0;
  private flickerTimer = 1.2;
  private flickerRemaining = 0;
  private flickerStrength = 1;
  private blackoutRemaining = 0;
  private stamina = 1;
  private staminaRest = 0;
  private exhausted = false;
  private lastAppliedMovement = { x: 0, z: 0 };
  private lastCollisionCount = 0;

  constructor(private physics: RAPIER.World, private camera: THREE.PerspectiveCamera, private input: Input) {
    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(CONFIG.spawn.x, 0.87, CONFIG.spawn.z));
    this.collider = physics.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), this.body);
    this.ctrl = physics.createCharacterController(0.02);
    this.ctrl.setSlideEnabled(true);
    this.ctrl.enableAutostep(0.35, 0.2, true);
    this.ctrl.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(48));
    this.ctrl.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(58));
    this.ctrl.enableSnapToGround(0.22);
    this.ctrl.setApplyImpulsesToDynamicBodies(true);
    camera.rotation.order = 'YXZ';
    this.flashlight = new THREE.SpotLight(0xf3ebd8, 72, 36, 0.46, 0.55, 1.3);
    this.flashlight.position.set(0.2, -0.14, -0.35);
    this.flashlight.castShadow = false;
    const target = new THREE.Object3D();
    target.position.set(0, -0.02, -8);
    camera.add(this.flashlight, target);
    this.flashlight.target = target;
    this.torchModel = loadModel('flashlight', 0.3, model => {
      // Auto-orient the replaced flashlight.glb horizontally along -Z in local space.
      const localSize = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
      const pivot = new THREE.Group();
      if (localSize.y >= localSize.x && localSize.y >= localSize.z) {
        model.position.set(0, -localSize.y * 0.5, 0);
        pivot.rotation.set(-Math.PI / 2, 0, 0);
      } else if (localSize.x >= localSize.z) {
        model.position.set(0, -localSize.y * 0.5, 0);
        pivot.rotation.set(0, Math.PI / 2, 0);
      } else {
        model.position.set(0, -localSize.y * 0.5, 0);
      }
      pivot.add(model);
      this.torchModel.add(pivot);
      model.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = false;
        object.receiveShadow = false;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          material.fog = false;
          if (material instanceof THREE.MeshStandardMaterial) {
            material.emissive.setHex(0x1f1c17);
            material.emissiveIntensity = 0.45;
          }
        }
        object.renderOrder = 10;
      });
      const glow = new THREE.Mesh(
        new THREE.CircleGeometry(0.028, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false }),
      );
      glow.position.set(0, 0, -0.145);
      glow.rotation.y = Math.PI;
      glow.visible = this.torchOn;
      this.torchGlow = glow;
      this.torchModel.add(glow);
    });
    this.torchModel.position.set(0.28, -0.22, -0.46);
    this.heldModels.set('torch', this.torchModel);
    this.heldModel = this.torchModel;
    camera.add(this.torchModel);

    // Fake cylinder beam removed — rely on the real SpotLight for a clean beam and less overdraw.
    const beamGeometry = new THREE.BufferGeometry();
    this.beam = new THREE.Mesh(beamGeometry, new THREE.MeshBasicMaterial({ visible: false }));
    this.beam.visible = false;
    on('powerBlackout', ({ duration }) => {
      this.blackoutRemaining = Math.max(this.blackoutRemaining, duration);
    });
  }

  setEncounterDanger(value: number): void {
    this.encounterDanger = THREE.MathUtils.clamp(value, 0, 1);
  }

  getStamina(): number {
    return this.stamina;
  }

  isExhausted(): boolean {
    return this.exhausted;
  }

  teleport(position: { x: number; z: number }): void {
    this.body.setTranslation({ x: position.x, y: 0.87, z: position.z }, true);
    this.body.setNextKinematicTranslation({ x: position.x, y: 0.87, z: position.z });
    this.gravityVelocity = 0;
    this.grounded = true;
    this.state.position = { x: position.x, y: 0.87, z: position.z };
  }

  enterWardrobe(insideX: number, insideZ: number, facingYaw: number): void {
    // Shift camera slightly toward the front doors so the player peeks right through the slats.
    const outX = Math.sin(facingYaw);
    const outZ = Math.cos(facingYaw);
    this.teleport({ x: insideX + outX * 0.16, z: insideZ + outZ * 0.16 });
    // Three.js camera looks down -Z, while wardrobe front (+Z) rotates by facingYaw.
    // Adding PI points the camera straight OUT through the louver slats instead of at the back wall.
    const outwardYaw = facingYaw + Math.PI;
    this.hideBaseYaw = outwardYaw;
    this.yaw = outwardYaw;
    this.pitch = -0.02;
    this.eye = 1.52; // Centered behind the upper louver slats
    this.state.hidden = true;
    this.state.crouching = false;
    this.state.running = false;
    this.bob = Math.PI * 1.5;
  }

  exitWardrobe(outsideX: number, outsideZ: number): void {
    this.hideBaseYaw = null;
    this.teleport({ x: outsideX, z: outsideZ });
    this.state.hidden = false;
  }

  resetForNextDay(position: { x: number; z: number } = CONFIG.spawn): void {
    this.hideBaseYaw = null;
    this.teleport(position);
    this.yaw = 0;
    this.pitch = 0;
    this.eye = CONFIG.eyeStand;
    this.bob = 0;
    this.state.hidden = false;
    this.state.crouching = false;
    this.state.running = false;
    this.stamina = 1;
    this.staminaRest = 0;
    this.exhausted = false;
    this.encounterDanger = 0;
    this.blackoutRemaining = 0;
    this.flickerStrength = 1;
    this.flickerRemaining = 0;
    this.camera.position.set(position.x, CONFIG.eyeStand, position.z);
    this.camera.rotation.set(0, 0, 0);
  }

  setHeldItem(item: HeldItem): void {
    this.heldItem = item;
    let viewmodel = this.heldModels.get(item);
    if (!viewmodel) {
      if (item === 'note') {
        viewmodel = new THREE.Group();
        const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.3), new THREE.MeshStandardMaterial({ color: 0xe8ddb8, side: THREE.DoubleSide, fog: false }));
        paper.rotation.y = Math.PI; viewmodel.add(paper);
      } else if (item === 'masterKey') {
        viewmodel = new THREE.Group();
        const keyMat = new THREE.MeshStandardMaterial({ color: 0xd8b354, metalness: 0.82, roughness: 0.24, fog: false });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 16), keyMat);
        ring.position.set(0, 0, 0.08);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 8), keyMat);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(0, 0, -0.04);
        const toothA = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.032, 0.02), keyMat);
        toothA.position.set(0, -0.02, -0.1);
        const toothB = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.02), keyMat);
        toothB.position.set(0, -0.016, -0.07);
        viewmodel.add(ring, shaft, toothA, toothB);
      } else {
        const modelName = item === 'hammer' ? 'hammer' : 'old_lock_and_key';
        viewmodel = loadModel(modelName, item === 'hammer' ? 0.42 : 0.15, model => {
          model.traverse(object => {
            if (!(object instanceof THREE.Mesh)) return;
            object.castShadow = false;
            object.receiveShadow = false;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach(material => { material.fog = false; });
          });
        });
      }
      this.heldModels.set(item, viewmodel);
      this.camera.add(viewmodel);
    }
    this.heldModel = viewmodel;
    for (const [held, model] of this.heldModels) model.visible = held === item;
    this.flashlight.visible = item === 'torch' && this.torchOn;
    this.beam.visible = item === 'torch' && this.torchOn;
    if (this.torchGlow) this.torchGlow.visible = item === 'torch' && this.torchOn;
    this.swingRemaining = 0;
    this.switchAnim = 0.22;
  }

  useHeldItem(): void {
    if (this.heldItem === 'hammer') this.swingRemaining = 0.28;
  }

  movementDebug(): string {
    return `actual movement: x=${this.lastAppliedMovement.x.toFixed(3)} z=${this.lastAppliedMovement.z.toFixed(3)}; KCC collisions=${this.lastCollisionCount}`;
  }

  update(dt: number) {
    const i = this.input, s = this.state;
    this.elapsed += dt;
    if (i.takeTorchToggle()) {
      this.torchOn = !this.torchOn;
      const active = this.heldItem === 'torch' && this.torchOn && this.blackoutRemaining <= 0;
      this.flashlight.visible = active;
      this.beam.visible = active;
      if (this.torchGlow) this.torchGlow.visible = active;
    }
    this.flickerTimer -= dt;
    if (this.flickerRemaining > 0) {
      this.flickerRemaining = Math.max(0, this.flickerRemaining - dt);
      if (this.flickerRemaining === 0) this.flickerStrength = 1;
    }
    if (this.flickerTimer <= 0) {
      if (this.encounterDanger > 0.24 && Math.random() < 0.36) {
        this.flickerStrength = 0.18 + Math.random() * 0.42;
        this.flickerRemaining = 0.045 + Math.random() * 0.1;
      }
      this.flickerTimer = this.encounterDanger > 0.24 ? 0.35 + Math.random() * 1.3 : 1.5 + Math.random() * 2.5;
    }
    if (this.blackoutRemaining > 0) this.blackoutRemaining = Math.max(0, this.blackoutRemaining - dt);
    const torchActive = this.heldItem === 'torch' && this.torchOn && this.blackoutRemaining <= 0;
    this.flashlight.visible = torchActive;
    this.beam.visible = false;
    // Keep enough torchlight bleeding out through the slats so the room stays clearly visible.
    const hideDim = s.hidden ? 0.55 : 1.0;
    this.flashlight.intensity = torchActive ? (72 - this.encounterDanger * 8) * this.flickerStrength * hideDim : 0;
    this.flashlight.color.setRGB(
      0.95 - this.encounterDanger * 0.14,
      0.92 - this.encounterDanger * 0.1,
      0.84 + this.encounterDanger * 0.08,
    );
    (this.beam.material as THREE.MeshBasicMaterial).opacity = torchActive ? 0.022 * this.flickerStrength : 0;
    if (this.torchGlow) this.torchGlow.visible = torchActive;
    this.yaw -= i.lookX * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - i.lookY * 0.0022, -1.4, 1.4);
    i.lookX = i.lookY = 0;

    if (s.hidden && this.hideBaseYaw !== null) {
      let diff = this.yaw - this.hideBaseYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      diff = THREE.MathUtils.clamp(diff, -0.75, 0.75);
      this.yaw = this.hideBaseYaw + diff;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.42, 0.42);
      this.eye = THREE.MathUtils.damp(this.eye, 1.52, 12, dt);
      const hp = this.body.translation();
      s.position = { x: hp.x, y: hp.y, z: hp.z };
      s.running = false;
      this.camera.position.set(hp.x, this.eye, hp.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
      this.heldModel.visible = false;
      return;
    }
    this.heldModel.visible = this.heldItem !== 'torch' ? true : this.heldModels.get('torch') === this.heldModel;

    const dir = new THREE.Vector3(i.moveX, 0, i.moveZ);
    if (dir.length() > 1) dir.normalize();
    const moving = !s.hidden && dir.lengthSq() > 0.01;
    if (i.crouch) s.crouching = true;
    else if (!s.crouching || this.canStand()) s.crouching = false;
    const wantsRun = moving && i.run && !i.crouch;
    s.running = wantsRun && !this.exhausted && this.stamina > 0;
    if (s.running) {
      // 10 seconds of continuous sprinting before empty.
      this.stamina = Math.max(0, this.stamina - dt / 10);
      this.staminaRest = 0;
      if (this.stamina <= 0) this.exhausted = true;
    } else if (this.stamina < 1) {
      // Regenerates immediately when resting; full refill from 0 -> 100% in ~3.5s.
      this.stamina = Math.min(1, this.stamina + dt / 3.5);
      if (this.exhausted && this.stamina >= 0.2) this.exhausted = false;
    }
    const speed = s.hidden ? 0 : s.crouching ? CONFIG.crouch : s.running ? CONFIG.run : CONFIG.walk;
    dir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
    const beforeMovement = this.body.translation();
    const fixed = 1 / 60;
    this.accumulator = Math.min(this.accumulator + dt, fixed * 4);
    let landed = false;
    while (this.accumulator >= fixed) {
      const t = this.body.translation();
      const targetBodyY = s.crouching ? 0.52 : 0.87;
      const heightCorrection = THREE.MathUtils.clamp(targetBodyY - t.y, -2.4 * fixed, 2.4 * fixed);
      if (this.grounded && this.gravityVelocity < 0) this.gravityVelocity = -0.55;
      else this.gravityVelocity -= 9.81 * fixed;
      const vertical = heightCorrection + this.gravityVelocity * fixed;
      this.ctrl.computeColliderMovement(this.collider, {
        x: dir.x * speed * fixed,
        y: vertical,
        z: dir.z * speed * fixed,
      });
      const m = this.ctrl.computedMovement();
      this.lastCollisionCount = this.ctrl.numComputedCollisions();
      let moveX = m.x, moveZ = m.z;
      const requestedHorizontal = Math.hypot(dir.x * speed * fixed, dir.z * speed * fixed);
      if (requestedHorizontal > 0.01 && Math.hypot(moveX, moveZ) < 0.01) {
        const side = i.moveX < -0.01 ? -1 : 1;
        moveX += -dir.z * 0.012 * side;
        moveZ += dir.x * 0.012 * side;
      }
      this.body.setNextKinematicTranslation({ x: t.x + moveX, y: t.y + m.y, z: t.z + moveZ });
      this.physics.timestep = fixed;
      this.physics.step();
      const nowGrounded = this.ctrl.computedGrounded();
      if (nowGrounded && !this.grounded && this.gravityVelocity < -3.2) landed = true;
      this.grounded = nowGrounded;
      if (this.grounded && this.gravityVelocity < 0) this.gravityVelocity = -0.55;
      this.accumulator -= fixed;
    }
    if (landed) emit('playerNoise', { position: { x: this.body.translation().x, y: 0, z: this.body.translation().z }, loudness: 0.62 });

    const p = this.body.translation();
    this.lastAppliedMovement = { x: p.x - beforeMovement.x, z: p.z - beforeMovement.z };
    s.position = { x: p.x, y: p.y, z: p.z };
    this.eye = THREE.MathUtils.damp(this.eye, s.crouching || s.hidden ? CONFIG.eyeCrouch : CONFIG.eyeStand, 10, dt);
    const mode = s.crouching ? 'crouch' : s.running ? 'run' : 'walk';
    const stride = CONFIG.stepLen[mode];
    const travelled = Math.hypot(this.lastAppliedMovement.x, this.lastAppliedMovement.z);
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
    const bob = moving ? Math.sin(this.bob) * 0.012 : 0;
    const sway = moving ? Math.sin(this.elapsed * (s.running ? 11 : 6)) * 0.008 : Math.sin(this.elapsed * 1.2) * 0.003;
    const sprintDrop = s.running ? 0.12 : 0;
    if (this.swingRemaining > 0) this.swingRemaining = Math.max(0, this.swingRemaining - dt);
    if (this.switchAnim > 0) this.switchAnim = Math.max(0, this.switchAnim - dt);
    const swing = this.swingRemaining > 0 ? Math.sin((1 - this.swingRemaining / 0.28) * Math.PI) : 0;
    const raiseOffset = this.switchAnim > 0 ? -(this.switchAnim / 0.22) * 0.22 : 0;
    const x = this.heldItem === 'torch' ? 0.28 : 0.3;
    this.heldModel.position.set(x + sway, -0.22 + bob - sprintDrop + raiseOffset, this.heldItem === 'torch' ? -0.46 : -0.5);
    this.heldModel.rotation.set((s.running ? -0.18 : 0) - swing * 1.1, sway * 0.4, sway * 0.6);
    this.camera.updateMatrixWorld(true);
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    const forward = this.camera.getWorldDirection(new THREE.Vector3());
    const hit = this.physics.castRay(
      new RAPIER.Ray(
        { x: origin.x, y: origin.y, z: origin.z },
        { x: forward.x, y: forward.y, z: forward.z },
      ),
      0.8,
      true,
      undefined,
      undefined,
      this.collider,
    );
    const wallPush = hit && hit.timeOfImpact > 0.05 ? Math.min((0.8 - hit.timeOfImpact) * 0.4, 0.2) : 0;
    this.heldModel.position.z += wallPush;
  }

  private canStand(): boolean {
    const t = this.body.translation();
    const hit = this.physics.intersectionWithShape(
      { x: t.x, y: 0.87, z: t.z },
      { x: 0, y: 0, z: 0, w: 1 },
      new RAPIER.Capsule(0.5, 0.35),
      undefined, undefined, this.collider,
      undefined,
      collider => collider.parent() === null || collider.parent()?.isFixed() === true,
    );
    return hit === null;
  }
}
