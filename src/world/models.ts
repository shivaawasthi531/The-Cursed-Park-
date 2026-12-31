import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const templates = new Map<string, Promise<THREE.Object3D | null>>();

export function modelUrl(name: string): string {
  const file = name.endsWith('.glb') ? name : `${name}.glb`;
  const configuredBase = import.meta.env?.BASE_URL ?? '/';
  const base = configuredBase.endsWith('/') ? configuredBase : `${configuredBase}/`;
  return `${base}models/${file}`;
}

/** Return a usable placeholder immediately, then replace it with a cached, normalized GLB clone. */
export function loadModel(
  name: string,
  targetHeight = 1,
  onLoaded?: (model: THREE.Object3D) => void,
): THREE.Group {
  const root = new THREE.Group();
  const placeholder = new THREE.Mesh(
    new THREE.BoxGeometry(targetHeight * 0.38, targetHeight, targetHeight * 0.18),
    new THREE.MeshStandardMaterial({ color: 0x393630, roughness: 0.9 }),
  );
  placeholder.castShadow = placeholder.receiveShadow = true;
  root.add(placeholder);

  const path = modelUrl(name);
  let request = templates.get(path);
  if (!request) {
    request = loader.loadAsync(path).then(gltf => gltf.scene).catch(error => {
      console.warn(`[models] Could not load ${path}; keeping placeholder`, error);
      return null;
    });
    templates.set(path, request);
  }

  void request.then(template => {
    if (!template) return;
    const model = template.clone(true);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    model.scale.setScalar(targetHeight / Math.max(size.y, 0.001));
    model.updateMatrixWorld(true);
    bounds.setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -bounds.min.y, -center.z);
    model.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = object.receiveShadow = true;
    });
    root.remove(placeholder);
    placeholder.geometry.dispose();
    (placeholder.material as THREE.Material).dispose();
    root.add(model);
    root.userData.model = model;
    onLoaded?.(model);
  });
  return root;
}
