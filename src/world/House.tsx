import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  CanvasTexture, CubeCamera, DoubleSide, type Group, HalfFloatType, type Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, type Object3D,
  type PointLight, PMREMGenerator, RepeatWrapping, ShaderChunk, SRGBColorSpace, type Texture, TextureLoader, Vector2, WebGLCubeRenderTarget,
} from 'three';
import type { Lang } from '../i18n';
import { useStore } from '../store';
import { calm } from './beat';
import { useModel } from './models';
import { Museum } from './Museum';
import { FIRST_YEAR, small, STOREY, TOP, yearOf } from './place';
import { player } from './player';

type Kind = 'home' | 'year';

const load = (t: Texture, srgb: boolean) => { t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.anisotropy = 8; return t; };

/** Walls, floors and stairs carry their light with them: it was worked out beforehand, with every bounce, like in a photograph. */
function useSurfaces(kind: Kind) {
  const [light, oak, oakN, plaster, cloth] = useLoader(TextureLoader,
    [`/world/home/${kind}_light.webp`, ...['oak', 'oak_n', 'plaster_n', 'cloth_n'].map((n) => `/world/home/${n}.webp`)]) as [Texture, Texture, Texture, Texture, Texture];
  return useMemo(() => {
    const glow = light.clone(); glow.flipY = false; glow.channel = 1; glow.colorSpace = SRGBColorSpace; glow.anisotropy = 4; glow.needsUpdate = true;
    const scaled = (t: Texture, by: number, srgb = false) => { const c = load(t.clone(), srgb); c.repeat.setScalar(by); c.needsUpdate = true; return c; };
    const wood = scaled(oak, 0.5, true), woodN = scaled(oakN, 0.5), wall = scaled(plaster, 0.7), weave = scaled(cloth, 4);
    const make = (color: string, roughness: number, extra: object = {}) => {
      const m = new MeshStandardMaterial({ color, roughness, lightMap: glow, lightMapIntensity: Math.PI * 4 * 0.5, envMapIntensity: 0.55, side: DoubleSide, ...extra });
      m.onBeforeCompile = (s) => {
        // The baked light already holds the lamps, the sun and the sky; only reflections are added live
        s.fragmentShader = s.fragmentShader
          .replace('#include <lights_fragment_begin>', `${ShaderChunk.lights_fragment_begin}\nreflectedLight.directDiffuse = vec3(0.); reflectedLight.directSpecular = vec3(0.);`)
          .replace('#include <lights_fragment_maps>', ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', ''));
      };
      return m;
    };
    const n = (t: Texture, v: number) => ({ normalMap: t, normalScale: new Vector2(v, v) });
    const all: Record<string, MeshStandardMaterial> = {
      floor: make('#ffffff', 0.42, { map: wood, ...n(woodN, 0.5) }), tread: make('#f2e4d6', 0.45, { map: wood, ...n(woodN, 0.5) }),
      handrail: make('#a88468', 0.4, { map: wood }), oakdark: make('#9c7a62', 0.45, { map: wood, ...n(woodN, 0.4) }),
      ceiling: make('#f4f1ec', 0.95), wall: make(kind === 'home' ? '#e9dcc8' : '#ece6db', 0.92, n(wall, 0.35)), trim: make('#f3f0ea', 0.55),
      frame: make('#17181a', 0.4), iron: make('#1d1e20', 0.38, { metalness: 0.7 }), rug: make('#c3ab98', 1, n(weave, 1.1)), linen: make('#efe6d8', 1, n(weave, 0.8)),
      marble: make('#dfdbd4', 0.24), soot: make('#1b1816', 0.95), b1: make('#7c2a30', 0.8), b2: make('#2c465e', 0.8), b3: make('#cbb995', 0.85), b4: make('#3c5743', 0.8), b5: make('#a8692f', 0.8),
    };
    return all;
  }, [light, oak, oakN, plaster, cloth, kind]);
}

function useShell(kind: Kind) {
  const { scene } = useModel(`home/${kind}`), look = useSurfaces(kind);
  return useMemo(() => {
    scene.traverse((o) => { const m = o as Mesh; if (m.isMesh) { const name = (m.material as { name: string }).name; if (look[name]) m.material = look[name]!; } });
    return scene;
  }, [scene, look]);
}

/** One piece of furniture. Blender's y is our -z. */
function Piece({ name, at, turn = 0, size = 1 }: { name: string; at: [number, number, number]; turn?: number; size?: number }) {
  const { scene } = useModel(`home/${name}`);
  const copy = useMemo(() => {
    const c = scene.clone();
    c.traverse((o) => {
      const m = o as Mesh; if (!m.isMesh) return;
      const mat = m.material as MeshPhysicalMaterial;
      if (mat.transparent) { mat.depthWrite = false; mat.envMapIntensity = 1; }
      if (small && mat.sheen) mat.sheen = 0; // costs too much on phones for what it adds
    });
    return c;
  }, [scene]);
  return <primitive object={copy} position={at} rotation-y={turn} scale={size} />;
}

/** The world outside the windows: a calm late sky and far soft trees. */
const outside = (() => {
  let t: CanvasTexture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 256);
    [[0, '#a9c3e0'], [0.45, '#e2dcd9'], [0.62, '#ffe3bd'], [0.7, '#f6cf9f']].forEach(([p, k]) => g.addColorStop(p as number, k as string));
    x.fillStyle = g; x.fillRect(0, 0, 512, 256); x.filter = 'blur(5px)';
    for (const [base, height, col] of [[182, 16, '#b9b39f'], [196, 22, '#8d9477'], [216, 28, '#626f52']] as const) {
      x.fillStyle = col; x.beginPath(); x.moveTo(-20, 280);
      for (let i = -20; i <= 532; i += 8) x.lineTo(i, base - (Math.sin(i * 0.031 + base) * 0.5 + Math.sin(i * 0.083 + base * 2) * 0.32 + Math.sin(i * 0.21) * 0.18) * height);
      x.lineTo(532, 280); x.fill();
    }
    t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
    return t;
  };
})();

function Fire() {
  const light = useRef<PointLight>(null), flames = useRef<Group>(null);
  const flame = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 44, 2, 32, 40, 30);
    g.addColorStop(0, '#fff3c8'); g.addColorStop(0.35, '#ffb347'); g.addColorStop(0.7, 'rgba(255,90,20,.45)'); g.addColorStop(1, 'rgba(255,60,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
  }, []);
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime;
    if (light.current) light.current.intensity = 2.4 + Math.sin(t * 9) * 0.35 + Math.sin(t * 23.7) * 0.25;
    flames.current?.children.forEach((f, i) => { const w = Math.sin(t * (7 + i * 1.7) + i * 2); f.scale.set(0.2 + w * 0.02, 0.36 + w * 0.07 + (i % 2) * 0.1, 1); f.position.x = -1.2 + (i - 2) * 0.12 + Math.sin(t * 5 + i) * 0.012; });
  });
  return (
    <>
      <group ref={flames}>{[0, 1, 2, 3, 4].map((i) => <sprite key={i} position={[-1.2 + (i - 2) * 0.12, 0.34, -4.3]}><spriteMaterial map={flame} transparent depthWrite={false} toneMapped={false} /></sprite>)}</group>
      <pointLight ref={light} position={[-1.2, 0.45, -3.9]} color="#ff9a4d" distance={5} decay={2} />
    </>
  );
}

const Home = memo(function Home({ lang }: { lang: Lang }) {
  const shell = useShell('home');
  const { scene } = useModel('home/letters'), brass = useBrass();
  const hello = useMemo(() => { const o = scene.getObjectByName(lang)!.clone(); o.position.set(0, 0, 0); o.traverse((m) => { (m as Mesh).material = brass; }); return o; }, [scene, lang, brass]);
  return (
    <>
      <primitive object={shell} />
      <Piece name="sofa" at={[-1.25, 0, 1.55]} turn={Math.PI} />
      <Piece name="velvet" at={[-3.75, 0, 0.35]} turn={Math.PI / 2} />
      <Piece name="chair" at={[0.75, 0, -0.55]} turn={-Math.PI / 2.6} />
      <Piece name="lamp" at={[-4.7, 0, 3.2]} />
      <Piece name="plant" at={[-4.75, 0, -3.05]} turn={0.6} size={1.25} />
      <Piece name="tablelamp" at={[2.72, 0.62, -4.24]} />
      <Piece name="boombox" at={[1.95, 0.735, -4.2]} size={11.5} />
      <Piece name="flowers" at={[-1, 0.4, 0.3]} turn={0.5} size={1.25} />
      <Piece name="cup" at={[-1.55, 0.4, 0.1]} turn={0.4} />
      <Piece name="candle" at={[-0.55, 1.3, -4.3]} size={0.8} />
      <Piece name="candle" at={[-1.85, 1.3, -4.3]} turn={0.8} size={0.62} />
      <Year year={FIRST_YEAR} at={[-1.2, 2.12, -4.46]} size={0.72} />
      <primitive object={hello} position={[-1.2, 1.7, -4.46]} />
      <Fire />
      <pointLight position={[2.72, 1.05, -4.15]} color="#ffc78a" intensity={1.4} distance={3.5} />
      <pointLight position={[-4.35, 1.62, 3.2]} color="#ffc78a" intensity={3} distance={4.5} />
    </>
  );
});

const useBrass = () => useMemo(() => new MeshStandardMaterial({ color: '#c99a55', metalness: 1, roughness: 0.27 }), []);

/** The year itself, in brass on the wall. */
function Year({ year, at, size }: { year: number; at: [number, number, number]; size: number }) {
  const { scene } = useModel('home/letters'), brass = useBrass();
  const digits = useMemo(() => [...String(year)].map((d) => { const o = scene.getObjectByName(`d${d}`)!.clone(); o.position.set(0, 0, 0); o.traverse((m) => { (m as Mesh).material = brass; }); return o; }), [scene, year, brass]);
  return <group position={at} scale={size}>{digits.map((o, i) => <primitive key={i} object={o} position-x={(i - 1.5) * 0.62} />)}</group>;
}

/** Every year has the same rooms, so the shell is loaded once and shared. */
function YearStorey({ storey, lang, near }: { storey: number; lang: Lang; near: boolean }) {
  const shell = useShell('year'), last = storey === TOP;
  const copy = useMemo(() => {
    const c: Object3D = shell.clone();
    if (last) { const s = c.getObjectByName('stairs'); if (s) s.visible = false; }
    return c;
  }, [shell, last]);
  return (
    <group position-y={storey * STOREY}>
      <primitive object={copy} />
      {last && <mesh position={[4.7, 3.02, -0.28]} rotation-x={Math.PI / 2}><planeGeometry args={[1.7, 5.1]} /><meshBasicMaterial color="#dcc3a6" toneMapped={false} /></mesh>}
      {near && (
        <>
          <Year year={yearOf(storey)} at={[-0.65, 1.32, -4.45]} size={1.3} />
          <Piece name="pouf" at={[-1.2, 0, 0]} turn={0.2} size={1.55} />
          <Piece name="pouf" at={[0.35, 0, -0.1]} turn={1.1} size={1.55} />
          <Piece name="plant" at={[-4.8, 0, 0]} turn={0.4} size={1.3} />
          <Piece name="camera" at={[3, 0, 3.9]} turn={2.6} size={0.19} />
          <Museum year={yearOf(storey)} lang={lang} />
        </>
      )}
    </group>
  );
}

/** Reflections and soft light for people and furniture are taken from the room they are in. */
function Around({ kind }: { kind: Kind }) {
  const { gl, scene } = useThree(), wait = useRef(0), made = useRef<Partial<Record<Kind, Texture>>>({});
  useEffect(() => { wait.current = 0; }, [kind]);
  useEffect(() => () => { scene.environment = null; Object.values(made.current).forEach((t) => t.dispose()); }, [scene]);
  useFrame(() => {
    if (made.current[kind]) { scene.environment = made.current[kind]!; scene.environmentIntensity = 1.25; return; }
    if (++wait.current !== 4) return;
    const target = new WebGLCubeRenderTarget(small ? 128 : 256, { type: HalfFloatType }), eye = new CubeCamera(0.2, 60, target), make = new PMREMGenerator(gl);
    const y = kind === 'home' ? 0 : Math.max(1, Math.round(player.at.y / STOREY)) * STOREY;
    eye.position.set(-0.6, y + 1.5, -0.9); eye.update(gl, scene);
    made.current[kind] = make.fromCubemap(target.texture).texture; make.dispose(); target.dispose();
  });
  return null;
}

export function House({ lang }: { lang: Lang }) {
  const storey = useStore((s) => s.storey), sky = useRef<Mesh>(null);
  const [seen] = useState(() => new MeshBasicMaterial({ map: outside(), color: '#ffffff', fog: false }));
  useFrame(() => {
    const now = Math.min(TOP, Math.max(0, Math.floor((player.at.y + 0.6) / STOREY)));
    if (now !== useStore.getState().storey) useStore.setState({ storey: now });
    if (sky.current) sky.current.position.y = player.at.y * 0.93 + 5.4;
  });
  const shown = [storey - 1, storey, storey + 1].filter((s) => s >= 0 && s <= TOP);
  return (
    <>
      <color attach="background" args={['#cfd8e0']} />
      <mesh ref={sky} material={seen} position={[-12, 2, 0]} rotation-y={Math.PI / 2}><planeGeometry args={[44, 20]} /></mesh>
      {shown.map((s) => (
        <Suspense key={s}>{s === 0 ? <Home lang={lang} /> : <YearStorey storey={s} lang={lang} near={s === storey || (s === storey + 1)} />}</Suspense>
      ))}
      <directionalLight position={[-8, 5, 1.5]} intensity={1.15} color="#ffe2bf" />
      <Around kind={storey ? 'year' : 'home'} />
    </>
  );
}

