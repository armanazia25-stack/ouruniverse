import { useLoader } from '@react-three/fiber';
import type { Material, Mesh, Object3D, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const useModel = (path: string) =>
  useLoader(GLTFLoader, `/world/${path}.glb`, (l) => { l.setMeshoptDecoder(MeshoptDecoder); });

/** Gives every part of a loaded model its material by part name. */
export function dress(root: Object3D, give: (name: string, unit: Vector3) => Material | null, shadow = true): Object3D {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const made = give(m.name || m.parent?.name || '', m.scale);
    if (made) m.material = made; else m.visible = false;
    m.castShadow = shadow; m.receiveShadow = true;
  });
  return root;
}
