import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BackSide, CanvasTexture, ShaderMaterial, SRGBColorSpace } from 'three';
import { maker } from './light';
import { small } from './place';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** A plain soft evening colour behind the two people, the same colour under their feet. */
export function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const made = maker(gl).fromScene(new RoomEnvironment(), 0.05).texture;
    scene.environment = made; scene.environmentIntensity = 0.5;
    return () => { if (scene.environment === made) scene.environment = null; made.dispose(); };
  }, [gl, scene]);
  const wall = useMemo(() => new ShaderMaterial({
    side: BackSide, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p;
      float noise(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec3 d = normalize(p); float h = d.y;
        vec3 low = vec3(.66, .56, .66), mid = vec3(.95, .79, .74), high = vec3(.36, .42, .64);
        vec3 c = mix(mid, high, smoothstep(-.02, .42, h)); c = mix(c, low, smoothstep(.0, -.42, h));
        float glow = exp(-dot(vec2(d.x, h - .06), vec2(d.x, h - .06)) * 7.) * step(d.z, 0.);
        c += glow * vec3(.10, .08, .05);
        gl_FragColor = vec4(c + (noise(gl_FragCoord.xy) - .5) / 190., 1.);
      }`,
  }), []);
  return (
    <>
      <mesh material={wall} position-y={1.1}><sphereGeometry args={[30, 48, 32]} /></mesh>
      <directionalLight position={[2.6, 3.6, 3.4]} intensity={2.1} color="#ffeedd" castShadow shadow-mapSize={small ? [1024, 1024] : [2048, 2048]} shadow-normalBias={0.012} shadow-bias={-0.0004} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-1.5, 1.5, 1.5, -1.5, 0.5, 12]} />
      </directionalLight>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow><planeGeometry args={[7, 7]} /><shadowMaterial color="#2c1a2c" opacity={0.34} transparent /></mesh>
      <directionalLight position={[-4, 3, -3]} intensity={1.3} color="#b9c8ff" />
    </>
  );
}

let soft: CanvasTexture | null = null;
/** The soft shadow under a person. */
export function shade(): CanvasTexture {
  if (soft) return soft;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(30,18,12,.62)'); g.addColorStop(0.45, 'rgba(30,18,12,.28)'); g.addColorStop(1, 'rgba(30,18,12,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  soft = new CanvasTexture(c); soft.colorSpace = SRGBColorSpace;
  return soft;
}
