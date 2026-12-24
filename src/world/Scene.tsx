import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, type Group, MathUtils,
  type Mesh, type PerspectiveCamera, type Points, Vector3,
} from 'three';
import { useStore } from '../store';
import { Character } from './Character';
import { calm, DIVE_SECONDS } from './timing';
import { heart, island, lantern, random, tree } from './voxels';

const small = matchMedia('(pointer: coarse)').matches;
const HEART_AT = new Vector3(0, 5.4, -1);

const sky = {
  uniforms: { top: { value: new Color('#120c2b') }, mid: { value: new Color('#3b2360') }, low: { value: new Color('#e98a86') } },
  vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform vec3 top, mid, low; varying vec3 p;
    void main(){ float h = normalize(p).y;
      vec3 c = h > .12 ? mix(mid, top, smoothstep(.12, .75, h)) : mix(low, mid, smoothstep(-.42, .12, h));
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
};

function dots(count: number, seed: number, place: (r: () => number) => [number, number, number], colors: string[]) {
  const r = random(seed), pos = new Float32Array(count * 3), col = new Float32Array(count * 3), c = new Color();
  for (let i = 0; i < count; i++) {
    pos.set(place(r), i * 3);
    c.set(colors[Math.floor(r() * colors.length)]!).multiplyScalar(0.5 + r() * 0.5);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,170,170,.75)'); g.addColorStop(0.4, 'rgba(255,130,160,.25)'); g.addColorStop(1, 'rgba(255,120,160,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

function Sky() {
  const stars = useMemo(() => dots(small ? 900 : 1800, 3, (r) => {
    const a = r() * Math.PI * 2, y = r() * 1.15 - 0.15, k = Math.sqrt(Math.max(0, 1 - y * y));
    return [Math.cos(a) * k * 90, y * 90, Math.sin(a) * k * 90];
  }, ['#ffffff', '#ffe3d1', '#cfe8ff']), []);
  return (
    <>
      <mesh scale={100}><sphereGeometry args={[1, 32, 24]} /><shaderMaterial args={[sky]} side={BackSide} depthWrite={false} /></mesh>
      <points geometry={stars}><pointsMaterial size={2.2} sizeAttenuation={false} vertexColors transparent depthWrite={false} /></points>
    </>
  );
}

function Petals() {
  const ref = useRef<Points>(null);
  const g = useMemo(() => dots(small ? 60 : 130, 11, (r) => [r() * 18 - 9, r() * 9, r() * 16 - 8], ['#ffc2d1', '#ffd6e0', '#ffe9b8']), []);
  useFrame(({ clock }, dt) => {
    if (calm || !ref.current) return;
    const p = g.attributes.position as BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) - dt * (0.2 + (i % 5) * 0.05);
      p.setXYZ(i, p.getX(i) + Math.sin(clock.elapsedTime * 0.7 + i) * dt * 0.25, y < -1 ? 9 : y, p.getZ(i));
    }
    p.needsUpdate = true;
  });
  return <points ref={ref} geometry={g} frustumCulled={false}><pointsMaterial size={0.09} vertexColors transparent opacity={0.9} depthWrite={false} /></points>;
}

function Heart() {
  const g = useMemo(heart, []), glow = useMemo(glowTexture, []);
  const ref = useRef<Group>(null), body = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, phase = useStore.getState().phase;
    if (!ref.current || !body.current) return;
    if (calm) return;
    const beat = Math.exp(-((t % 1.6) * 5)) * 0.05 + Math.exp(-(Math.abs((t % 1.6) - 0.28) * 9)) * 0.035;
    ref.current.scale.setScalar(1 + beat);
    ref.current.position.y = HEART_AT.y + Math.sin(t * 0.8) * 0.12;
    body.current.rotation.y = MathUtils.lerp(body.current.rotation.y, phase === 'dive' ? 0 : Math.sin(t * 0.35) * 0.32, 0.06);
  });
  return (
    <group ref={ref} position={HEART_AT}>
      <mesh ref={body} geometry={g}><meshStandardMaterial vertexColors roughness={0.5} emissive="#ffffff" emissiveIntensity={0.02} /></mesh>
      <sprite scale={9} renderOrder={-1}><spriteMaterial map={glow} blending={AdditiveBlending} depthWrite={false} transparent opacity={0.8} /></sprite>
      <pointLight color="#ffe6df" intensity={16} distance={14} position={[0, 0.4, 5]} />
    </group>
  );
}

function Land() {
  const land = useMemo(island, []), lamp = useMemo(lantern, []);
  const trees = useMemo(() => [
    { g: tree(4), at: [-5.6, 0, -2.6] as const, s: 1.05 }, { g: tree(9), at: [5.4, 0, -3.4] as const, s: 1.2 },
    { g: tree(15), at: [-3.6, 0, -6] as const, s: 0.85 }, { g: tree(28), at: [6.2, 0, 1.8] as const, s: 0.75 },
  ], []);
  return (
    <>
      <mesh geometry={land} receiveShadow><meshLambertMaterial vertexColors /></mesh>
      {trees.map((t) => (
        <mesh key={t.at.join()} geometry={t.g} position={t.at} scale={t.s} castShadow receiveShadow><meshLambertMaterial vertexColors /></mesh>
      ))}
      {([[-2.3, 0, 3.4], [2.3, 0, 3.4], [-2.3, 0, -0.8], [2.3, 0, -0.8]] as const).map((at, i) => (
        <group key={i} position={at}>
          <mesh geometry={lamp.post} castShadow><meshLambertMaterial vertexColors /></mesh>
          <mesh geometry={lamp.light}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
          {(i < 2 || !small) && <pointLight color="#ffc877" intensity={5} distance={5.5} position={[0, 1.7, 0.2]} />}
        </group>
      ))}
    </>
  );
}

/** Moves the camera between the moments of the story, and lets the person look around once inside. */
function Camera() {
  const { camera, gl, size } = useThree();
  const look = useRef(new Vector3(0, 4.4, 0)), started = useRef(0), turn = useRef({ yaw: 0, pitch: 0.2 });
  const was = useRef('');

  useEffect(() => {
    const el = gl.domElement;
    let from: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { if (useStore.getState().phase === 'world') { from = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); } };
    const move = (e: PointerEvent) => {
      if (!from) return;
      turn.current.yaw -= (e.clientX - from.x) * 0.005;
      turn.current.pitch = MathUtils.clamp(turn.current.pitch + (e.clientY - from.y) * 0.004, 0.02, 0.9);
      from = { x: e.clientX, y: e.clientY };
    };
    const up = () => { from = null; };
    const key = (e: KeyboardEvent) => {
      if (useStore.getState().phase !== 'world' || (e.target as HTMLElement).closest?.('input,button,dialog')) return;
      if (e.key === 'ArrowLeft') turn.current.yaw -= 0.12;
      if (e.key === 'ArrowRight') turn.current.yaw += 0.12;
    };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); addEventListener('keydown', key);
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); removeEventListener('keydown', key);
    };
  }, [gl]);

  const to = useMemo(() => new Vector3(), []), at = useMemo(() => new Vector3(), []);
  useFrame(({ clock }, dt) => {
    const cam = camera as PerspectiveCamera;
    const { phase, picked } = useStore.getState();
    const tall = size.width < size.height;
    let speed = 2.2, fov = tall ? 58 : 45;
    if (phase !== was.current) { started.current = clock.elapsedTime; }
    if (phase === 'dive') {
      const k = Math.min(1, (clock.elapsedTime - started.current) / (DIVE_SECONDS || 1));
      to.set(0, HEART_AT.y, MathUtils.lerp(tall ? 14 : 11, HEART_AT.z + 0.6, k * k * k)); at.copy(HEART_AT);
      fov += k * k * 40; speed = 9;
    } else if (phase === 'choose') {
      // Out of the heart and down to the two of them
      if (was.current === 'dive') { cam.position.set(0, 5, 2); look.current.set(0, 2, 6); }
      const side = picked === 'alia' ? -0.55 : picked === 'zangar' ? 0.55 : 0;
      to.set(side, 1.7, (tall ? 9.2 : 7.6) - (picked ? 0.8 : 0)); at.set(side, tall ? 0.55 : 0.8, 2.5);
    } else if (phase === 'world') {
      if (was.current === 'dive') { cam.position.set(0, 6, 3); look.current.set(0, 3, 6); }
      const { yaw, pitch } = turn.current, d = tall ? 19 : 14;
      to.set(Math.sin(yaw) * Math.cos(pitch) * d, 2.6 + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
      at.set(0, 3, 0); speed = 3.2;
    } else {
      to.set(Math.sin(clock.elapsedTime * 0.15) * (calm ? 0 : 0.8), 5.1, tall ? 14 : 11); at.set(0, tall ? 4.2 : 3.75, 0);
    }
    const k = calm || !was.current ? 1 : 1 - Math.exp(-speed * Math.min(dt, 0.1));
    cam.position.lerp(to, k); look.current.lerp(at, k); cam.lookAt(look.current);
    const f = MathUtils.lerp(cam.fov, fov, k);
    if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    was.current = phase;
  });
  return null;
}

function Pair() {
  const { me, phase, picked, avatars, set } = useStore();
  const look = (id: string) => me.profiles?.find((p) => p.id === id)?.look ?? NO_LOOK;
  const choosing = phase === 'choose';
  return (
    <>
      <Character id="alia" look={look('alia')} photo={avatars.alia} position={[-0.75, 0, 2.6]} turn={0.18}
        greeting={choosing && picked === 'alia'} onPick={choosing ? () => set({ picked: 'alia' }) : undefined} />
      <Character id="zangar" look={look('zangar')} photo={avatars.zangar} position={[0.75, 0, 2.6]} turn={-0.18}
        greeting={choosing && picked === 'zangar'} onPick={choosing ? () => set({ picked: 'zangar' }) : undefined} />
    </>
  );
}
const NO_LOOK = {};

export default function Scene() {
  return (
    <Canvas shadows={!small} dpr={[1, small ? 1.5 : 2]} camera={{ fov: 45, near: 0.1, far: 220, position: [0, 5.1, 11] }} aria-hidden>
      <Sky />
      <hemisphereLight args={['#c9b8ff', '#5a3a4a', 1.5]} />
      <directionalLight color="#ffd2b8" intensity={2} position={[-7, 11, 8]} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.04}>
        <orthographicCamera attach="shadow-camera" args={[-11, 11, 11, -11, 1, 32]} />
      </directionalLight>
      <Land />
      <Heart />
      <Pair />
      <Petals />
      <Camera />
    </Canvas>
  );
}
