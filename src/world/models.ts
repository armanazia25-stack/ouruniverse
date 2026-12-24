import { useLoader } from '@react-three/fiber';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const useModel = (path: string) =>
  useLoader(GLTFLoader, `/world/${path}.glb`, (l) => { l.setMeshoptDecoder(MeshoptDecoder); });
