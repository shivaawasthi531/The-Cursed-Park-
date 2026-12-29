import * as THREE from 'three';
import { CONFIG } from '../shared/config';

export function createBats(scene: THREE.Scene, camera: THREE.Camera) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x0b0b10, side: THREE.DoubleSide, roughness: 0.8 });
  const wing = new THREE.Shape();
  wing.moveTo(0, 0.08);
  wing.lineTo(0.25, 0.16); wing.lineTo(0.55, 0.02); wing.lineTo(0.38, -0.02);
  wing.lineTo(0.3, -0.12); wing.lineTo(0.18, -0.05); wing.lineTo(0, -0.1);
  const wingGeo = new THREE.ShapeGeometry(wing).rotateX(-Math.PI / 2);
  const bodyGeo = new THREE.SphereGeometry(0.07, 10, 8).scale(1, 1, 1.8);

  const bats = [0, 1, 2].map(() => {
    const g = new THREE.Group();
    const right = new THREE.Mesh(wingGeo, mat), left = new THREE.Mesh(wingGeo, mat);
    left.scale.x = -1;
    g.add(new THREE.Mesh(bodyGeo, mat), right, left);
    g.visible = false;
    scene.add(g);
    return { g, right, left, v: new THREE.Vector3() };
  });
  let timer = 0, age = 0;
  const fwd = new THREE.Vector3();

  return (dt: number) => {
    timer += dt;
    age += dt;
    if (timer >= CONFIG.batEvery) { // burst from near you and fly away
      timer = age = 0;
      camera.getWorldDirection(fwd).setY(0).normalize();
      for (const b of bats) {
        b.g.position.copy(camera.position).addScaledVector(fwd, 2.5);
        b.g.position.x += Math.random() - 0.5;
        b.g.position.y += Math.random() * 0.4;
        b.v.copy(fwd).multiplyScalar(5).add(new THREE.Vector3((Math.random() - 0.5) * 4, 1 + Math.random(), (Math.random() - 0.5) * 4));
        b.g.lookAt(b.g.position.clone().add(b.v));
        b.g.visible = true;
      }
    }
    bats.forEach((b, i) => {
      b.g.position.addScaledVector(b.v, dt);
      const flap = Math.sin(age * 22 + i) * 0.8;
      b.right.rotation.z = flap;
      b.left.rotation.z = -flap;
      if (age > 3) b.g.visible = false;
    });
  };
}
