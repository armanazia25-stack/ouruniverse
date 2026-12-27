import { useFrame, useThree } from '@react-three/fiber';
import { memo, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  CanvasTexture, Color, DoubleSide, type Material, type Group, MathUtils, type Mesh, MeshBasicMaterial, type MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, ShaderMaterial, SRGBColorSpace, Texture, VideoTexture,
} from 'three';
import { useDays } from '../dates';
import { projector, useFilm } from '../film';
import { type Lang, T } from '../i18n';
import { useMusic } from '../music';
import { isEditing, useStore, yearNow } from '../store';
import { calm } from './beat';
import { Dreams } from './Dreams';
import { EVEN } from './light';
import { useModel } from './models';
import { Museum } from './Museum';
import { type DoorId, DOORS, FIRST_YEAR, museumAt, READY, roomAt, type RoomId, SCREEN, SEATS, small, strain, yearOf } from './place';
import { player } from './player';
import { type Room, useRoom } from './room';
import { Beams } from './Beams';
import { lit, noMoving, shadeMoving, shadeStill, STILL } from './sun';

/** Phones get the same furniture with a simpler shine; only velvet keeps its own, or it would lose its colour. */
const plain = new Map<Material, Material>();
function simple(m: MeshPhysicalMaterial): Material {
  let p = plain.get(m);
  if (!p && (!small || !m.isMeshPhysicalMaterial || m.sheen > 0)) plain.set(m, (p = lit(m)));
  if (!p) plain.set(m, (p = lit(new MeshStandardMaterial({ name: m.name, color: m.color, map: m.map, normalMap: m.normalMap, normalScale: m.normalScale, roughness: m.roughness, roughnessMap: m.roughnessMap, metalness: m.metalness, metalnessMap: m.metalnessMap, aoMap: m.aoMap, transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest }))));
  return p;
}

/** One piece of furniture. */
export function Piece({ name, at, turn = 0, size = 1 }: { name: string; at: [number, number, number]; turn?: number; size?: number }) {
  const { scene } = useModel(`home/${name}`);
  const copy = useMemo(() => {
    const c = scene.clone();
    c.traverse((o) => {
      const m = o as Mesh; if (!m.isMesh) return;
      const mat = (m.material = simple(m.material as MeshPhysicalMaterial)) as MeshPhysicalMaterial;
      if (mat.transparent) mat.depthWrite = false;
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
  const flames = useRef<Group>(null);
  const flame = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 44, 2, 32, 40, 30);
    g.addColorStop(0, '#fff3c8'); g.addColorStop(0.35, '#ffb347'); g.addColorStop(0.7, 'rgba(255,90,20,.45)'); g.addColorStop(1, 'rgba(255,60,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
  }, []);
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime;
    flames.current?.children.forEach((f, i) => { const w = Math.sin(t * (7 + i * 1.7) + i * 2); f.scale.set(0.2 + w * 0.02, 0.36 + w * 0.07 + (i % 2) * 0.1, 1); f.position.x = -1.2 + (i - 2) * 0.12 + Math.sin(t * 5 + i) * 0.012; });
  });
  return (
    <group ref={flames}>{[0, 1, 2, 3, 4].map((i) => <sprite key={i} position={[-1.2 + (i - 2) * 0.12, 0.34, -4.3]}><spriteMaterial map={flame} transparent depthWrite={false} toneMapped={false} /></sprite>)}</group>
  );
}

/** The strip of light hidden round the raised ceiling. */
const COVE: [x: number, z: number, wide: number, turn: number][] = [[0, -3.89, 9.8, 0], [0, 3.89, 9.8, 0], [-4.89, 0, 7.8, Math.PI / 2], [4.89, 0, 7.8, Math.PI / 2]];
const WARM = new Color('#ffe0b0').multiplyScalar(1.5);

const Home = memo(function Home({ lang }: { lang: Lang }) {
    const { scene } = useModel('home/letters'), brass = useBrass();
  const hello = useMemo(() => { const o = scene.getObjectByName(lang)!.clone(); o.position.set(0, 0, 0); o.traverse((m) => { (m as Mesh).material = brass; }); return o; }, [scene, lang, brass]);
  return (
    <group position={[-6.95, 0, 5]}>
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
      <Beams />
      {COVE.map(([x, z, w, turn], i) => <mesh key={i} userData={{ light: true }} position={[x, 2.935, z]} rotation-y={turn}><planeGeometry args={[w, 0.14]} /><meshBasicMaterial color={WARM} side={DoubleSide} /></mesh>)}
    </group>
  );
});

const useBrass = () => useMemo(() => new MeshStandardMaterial({ color: '#c99a55', metalness: 1, roughness: 0.27 }), []);

/** The year itself, in brass on the wall. */
function Year({ year, at, size, turn = 0 }: { year: number; at: [number, number, number]; size: number; turn?: number }) {
  const { scene } = useModel('home/letters'), brass = useBrass();
  const digits = useMemo(() => [...String(year)].map((d) => { const o = scene.getObjectByName(`d${d}`)!.clone(); o.position.set(0, 0, 0); o.traverse((m) => { (m as Mesh).material = brass; }); return o; }), [scene, year, brass]);
  return <group position={at} scale={size} rotation-y={turn}>{digits.map((o, i) => <primitive key={i} object={o} position-x={(i - 1.5) * 0.62} />)}</group>;
}


/** A small canvas on the wall: signs and screens. */
function useBoard(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, deps: unknown[]) {
  const board = useMemo(() => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
    return { x: c.getContext('2d')!, t };
  }, [w, h]);
  useEffect(() => () => board.t.dispose(), [board]);
  useEffect(() => {
    let live = true;
    document.fonts.ready.then(() => { if (live) { draw(board.x); board.t.needsUpdate = true; } });
    return () => { live = false; };
  }, [board, ...deps]);
  return board.t;
}
const SERIF = '"Literata Variable", Georgia, serif', SANS = '"Golos Text Variable", sans-serif';

/** The name of the room, next to its door. */
export function Sign({ text, at, turn }: { text: string; at: [number, number, number]; turn: number }) {
  const t = useBoard(512, 160, (x) => {
    const g = x.createLinearGradient(0, 0, 512, 160); g.addColorStop(0, '#c7a263'); g.addColorStop(0.5, '#ecd29b'); g.addColorStop(1, '#b98f4e');
    x.fillStyle = g; x.fillRect(0, 0, 512, 160); x.strokeStyle = '#5b431d'; x.lineWidth = 3; x.strokeRect(12, 12, 488, 136);
    x.fillStyle = '#2b1f0d'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 64px ${SERIF}`; x.fillText(text, 256, 84, 450);
  }, [text]);
  return <mesh position={at} rotation-y={turn}><boxGeometry args={[0.36, 0.1125, 0.012]} /><meshStandardMaterial map={t} metalness={0.5} roughness={0.35} /></mesh>;
}

const LEAVES: { id: DoorId; hinge: [number, number, number]; turn: number; swing: number; wide?: number }[] = [
  { id: 'home', hinge: [-1.43, 0, 3.5], turn: -Math.PI / 2, swing: -1.75 },
  { id: 'cabinet', hinge: [-1.43, 0, 11.7], turn: -Math.PI / 2, swing: -1.75 },
  { id: 'cinema', hinge: [1.43, 0, 8], turn: Math.PI / 2, swing: -1.75 },
  { id: 'dream', hinge: [1.43, 0, 17.3], turn: Math.PI / 2, swing: -1.75 },
  { id: 'museum', hinge: [-0.6, 0, 19.64], turn: 0, swing: -1.7, wide: 0.6 },
  { id: 'museum', hinge: [0.6, 0, 19.64], turn: Math.PI, swing: 1.7, wide: 0.6 },
];

/** White doors that open by themselves when someone comes near, and the two leaves of the lift. */
function Doors({ museum }: { museum: boolean }) {
  const { scene } = useModel('home/doors');
  const { gl } = useThree();
  const parts = useMemo(() => {
    const white = new MeshStandardMaterial({ color: '#efedea', roughness: 0.3, envMapIntensity: 1.25 }), dark = new MeshStandardMaterial({ color: '#17171a', roughness: 0.3, metalness: 0.8 });
    const brass = new MeshStandardMaterial({ color: '#a5977a', roughness: 0.3, metalness: 1 }), line = new MeshStandardMaterial({ color: '#4a3818', roughness: 0.5, metalness: 1 });
    const look: Record<string, MeshStandardMaterial> = { trim: white, handle: dark, steel: brass, line, groove: new MeshStandardMaterial({ color: '#a9a5a0', roughness: 0.6 }) };
    scene.traverse((o) => { const m = o as Mesh; if (m.isMesh) { const n = (m.material as { name: string }).name; if (look[n]) m.material = look[n]!; } });
    const get = (n: string) => { const c = scene.getObjectByName(n)!.clone(); return c; };
    return { leaves: LEAVES.map(() => get('door')), lift: [get('liftdoor'), get('liftdoor')] };
  }, [scene, gl]);
  const swing = useRef<(Group | null)[]>([]), slide = useRef<(Group | null)[]>([]), rooms = useRef<Group>(null);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), { at } = player, { storey, riding, room, me } = useStore.getState(), key = room === 'cabinet' || isEditing(me);
    for (const id of Object.keys(DOORS) as DoorId[]) {
      const d = DOORS[id], [x0, x1, z0, z1] = d.box, near = Math.hypot(at.x - (x0 + x1) / 2, at.z - (z0 + z1) / 2) < (id === 'lift' ? 2.6 : 1.75);
      const want = READY.has(id) && READY.has(storey ? 'museum' : 'hall') && near && (id === 'lift' ? !riding : !storey) && (id !== 'cabinet' || key) ? 1 : 0, by = dt / (id === 'lift' ? 0.9 : 0.55);
      d.open = want > d.open ? Math.min(1, d.open + by) : Math.max(0, d.open - by);
    }
    LEAVES.forEach((l, i) => { const g = swing.current[i]; if (g) g.rotation.y = l.turn + l.swing * MathUtils.smootherstep(DOORS[l.id].open, 0, 1); });
    const s = MathUtils.smootherstep(DOORS.lift.open, 0, 1) * 0.585;
    if (slide.current[0]) slide.current[0].position.x = -0.6 - s;
    if (slide.current[1]) slide.current[1].position.x = s;
    if (rooms.current) rooms.current.visible = !museum;
  });
  return (
    <>
      <group ref={rooms}>{LEAVES.map((l, i) => <group key={i} ref={(g) => { swing.current[i] = g; }} position={l.hinge} rotation-y={l.turn} scale={[l.wide ?? 1, l.wide ? 1.02 : 1, 1]}><primitive object={parts.leaves[i]!} /></group>)}</group>
      {parts.lift.map((o, i) => <group key={i} ref={(g) => { slide.current[i] = g; }} position={[i ? 0 : -0.6, 0, -0.17]}><primitive object={o} /></group>)}
    </>
  );
}

/** Which floor the lift is at, above its door and inside it. */
function LiftNumber({ storey }: { storey: number }) {
  const riding = useStore((s) => s.riding), shown = riding ? riding.now : storey;
  const t = useBoard(256, 100, (x) => {
    x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, 256, 100); x.fillStyle = '#ffb45c'; x.font = `600 62px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(shown ? String(yearOf(shown)) : T('Үй'), riding ? 146 : 128, 54); if (riding) { x.font = `600 44px ${SANS}`; x.fillText(riding.to > riding.from ? '▲' : '▼', 48, 54); }
  }, [shown, !!riding]);
  const face = <><planeGeometry args={[0.38, 0.148]} /><meshBasicMaterial map={t} toneMapped={false} /></>;
  return <><mesh position={[0, 2.52, 0.022]}>{face}</mesh><mesh position={[0, 2.36, -0.355]} rotation-y={Math.PI} scale={0.8}>{face}</mesh></>;
}

/** The film on the big screen; the hall grows dark while it plays. */
function Screen({ room }: { room: Room }) {
  const playing = useFilm((s) => s.playing), going = useFilm((s) => s.going);
  const look = useMemo(() => new ShaderMaterial({
    toneMapped: false, uniforms: { map: { value: null as Texture | null }, fit: { value: 1 }, on: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float fit, on; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - .5) * (fit > 1. ? vec2(1., fit) : vec2(1. / fit, 1.)) + .5;
        vec3 c = p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. ? vec3(0.) : texture2D(map, p).rgb;
        gl_FragColor = vec4(c * on, 1.);
        #include <colorspace_fragment>
      }`,
  }), []);
  useEffect(() => {
    if (!playing) return;
    const t = new VideoTexture(projector()); t.colorSpace = SRGBColorSpace; look.uniforms.map!.value = t;
    return () => { look.uniforms.map!.value = null; t.dispose(); };
  }, [playing, look]);
  useFrame((_, dt) => {
    const v = playing && projector(), want = playing ? (going ? 0.1 : 0.4) : 1;
    room.dim.value += (want - room.dim.value) * (1 - Math.exp(-1.6 * Math.min(dt, 0.1)));
    if (v && v.videoWidth) { look.uniforms.fit!.value = (v.videoWidth / v.videoHeight) / (SCREEN.wide / SCREEN.high); look.uniforms.on!.value = 1; } else look.uniforms.on!.value = 0;
  });
  return playing && <mesh position={[SCREEN.x - 0.01, SCREEN.y, SCREEN.z]} rotation-y={-Math.PI / 2} material={look}><planeGeometry args={[SCREEN.wide, SCREEN.high]} /></mesh>;
}

/** The screen in the cabinet shows how things are right now. */
function Office({ lang }: { lang: Lang }) {
  const { me } = useStore(), days = useDays((s) => s.list.length), films = useFilm((s) => s.list.length), music = useMusic((s) => s.on);
  const t = useBoard(1024, 580, (x) => {
    const g = x.createLinearGradient(0, 0, 1024, 580); g.addColorStop(0, '#1c2740'); g.addColorStop(1, '#5b2c47');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 580); x.fillStyle = '#fff'; x.textAlign = 'left'; x.font = `500 76px ${SERIF}`; x.fillText('Our Universe', 64, 132);
    const rows: [string, string][] = [[T('Музейдегі күндер'), String(days)], [T('Фильмдер'), String(films)], [T('Музыка'), T(music ? 'Қосулы' : 'Өшірулі')], [T('Өңдеу'), T(me.editUntil ? 'Қосулы' : 'Өшірулі')]];
    rows.forEach(([a, b], i) => { const y = 238 + i * 82; x.fillStyle = 'rgba(255,255,255,.78)'; x.font = `400 40px ${SANS}`; x.textAlign = 'left'; x.fillText(a, 64, y); x.fillStyle = '#fff'; x.font = `600 44px ${SANS}`; x.textAlign = 'right'; x.fillText(b, 960, y); x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(64, y + 24, 896, 2); });
  }, [lang, days, films, music, !!me.editUntil]);
  return (
    <>
      <mesh position={[-6.6, 1.685, 12.2]} rotation-y={Math.PI / 2}><planeGeometry args={[2.14, 1.21]} /><meshBasicMaterial map={t} toneMapped={false} /></mesh>
      <Piece name="chair" at={[-5.75, 0, 12.2]} turn={Math.PI / 2} /><Piece name="chair" at={[-3.5, 0, 11.6]} turn={-Math.PI / 2 - 0.4} />
      <Piece name="plant" at={[-2.1, 0, 14]} turn={0.5} size={1.15} /><Piece name="tablelamp" at={[-4.95, 0.75, 13]} />
    </>
  );
}

/** A room appears only when it can be seen, so the others cost nothing. */
const groups: Partial<Record<RoomId, Group>> = {};
const looks: Partial<Record<RoomId, Room>> = {};
const PICTURES = ['map', 'lightMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'envMap'] as const;

/** Gets a room ready bit by bit between two frames: shaders first, then one picture at a time. Its door opens only after that. */
function Shell({ id, onReady, children }: { id: RoomId; onReady: () => void; children?: (room: Room) => ReactNode }) {
  const room = useRoom(id), group = useRef<Group>(null), { gl, scene, camera } = useThree();
  useEffect(() => {
    let live = true;
    const g = group.current!; g.visible = false; groups[id] = g; looks[id] = room;
    if (!scene.environment || id === 'home') scene.environment = room.env;
    (async () => {
      const frame = () => new Promise((ok) => setTimeout(ok, 24));
      await frame();
      await gl.compileAsync(g, camera, scene).catch(() => {});
      const all = new Set<Texture>();
      g.traverse((o) => { for (const m of [(o as Mesh).material ?? []].flat()) for (const p of PICTURES) { const t = (m as unknown as Record<string, unknown>)[p]; if (t instanceof Texture && t.image) all.add(t); } });
      for (const t of all) { if (!live) return; gl.initTexture(t); await frame(); }
      if (!live) return;
      if (id === 'home') {
        g.traverse((o) => { const m = o as Mesh; if (m.isMesh && !(m.material as Material).transparent && !m.userData.light) m.layers.enable(STILL); });
        g.visible = true; shadeStill(gl, scene); g.visible = false;
      }
      READY.add(id); onReady();
    })();
    return () => { live = false; delete groups[id]; delete looks[id]; READY.delete(id); };
  }, [id, room, gl, scene, camera]);
  return <group ref={group}><primitive object={room.scene} />{children?.(room)}</group>;
}

/** The museum of one year. */
function Gallery({ lang }: { lang: Lang }) {
  const year = useStore(yearNow);
  return <><Year year={year} at={[0, 1.42, 6.735]} size={1.7} turn={Math.PI} /><Museum year={year} lang={lang} /></>;
}

/** The armchair that a press of the button would take. */
function Pick() {
  const ref = useRef<Mesh>(null);
  const glow = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 4, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,226,170,.95)'); g.addColorStop(0.55, 'rgba(255,205,130,.45)'); g.addColorStop(1, 'rgba(255,190,110,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
  }, []);
  useFrame(({ clock }) => {
    const m = ref.current, i = player.aim; if (!m) return;
    m.visible = i !== null; if (i === null) return;
    const s = SEATS[i]!; m.position.set(s.x + 0.07, s.y + 0.515, s.z); m.scale.setScalar(calm ? 1 : 1 + Math.sin(clock.elapsedTime * 4) * 0.06);
  });
  return <mesh ref={ref} rotation-x={-Math.PI / 2}><planeGeometry args={[0.5, 0.5]} /><meshBasicMaterial map={glow} transparent depthWrite={false} toneMapped={false} /></mesh>;
}

const KEY: Record<RoomId, number> = { home: 0.5, hall: 0.35, lift: 0.3, museum: 0.5, cabinet: 0.3, dream: 0.3, cinema: 0.12 };
const AMBIENT: Record<RoomId, number> = { home: 1.25, hall: 1.7, lift: 1.3, museum: 1.15, cabinet: 1.8, dream: 1.6, cinema: 2.4 };
/** The living room first, then the corridor, then everything behind its doors, one after another. */
const ORDER: RoomId[] = ['home', 'hall', 'museum', 'cinema', 'dream', 'cabinet', 'lift'];

/** What can be done at this place. */
function offer(now: RoomId): 'lift' | 'year' | 'films' | 'seat' | 'desk' | 'lock' | 'speaker' | 'dreams' | null {
  const { me, riding } = useStore.getState(), { at } = player, admin = me.role === 'admin';
  player.aim = null;
  if (now === 'lift') return riding ? null : 'lift';
  if (now === 'museum') return 'year';
  if (now === 'dream') return 'dreams';
  if (now === 'home') return Math.hypot(at.x + 4.9, at.z - 0.8) < 1.3 ? 'speaker' : null;
  if (now === 'hall') return admin && !isEditing(me) && at.x < 0.6 && Math.abs(at.z - 12.2) < 1.1 ? 'lock' : null;
  if (now === 'cabinet') return !admin ? null : at.x < -5.3 && (at.z > 13.2 || at.z < 11.2) ? 'speaker' : Math.hypot(at.x + 5.3, at.z - 12.2) < 2.1 ? 'desk' : null;
  // The armchair nearest to where the person looks
  let least = 2.1; const lx = -Math.sin(player.yaw), lz = -Math.cos(player.yaw);
  SEATS.forEach((s, i) => { const dx = s.x - at.x, dz = s.z - at.z, d = Math.hypot(dx, dz); if (d > 2.6) return; const score = d * (1.5 - (dx * lx + dz * lz) / (d || 1)); if (score < least) { least = score; player.aim = i; } });
  return player.aim === null ? 'films' : 'seat';
}

export function House({ lang }: { lang: Lang }) {
  const storey = useStore((s) => s.storey), music = useMusic((s) => s.on), going = useStore((s) => s.going);
  const [ready, setReady] = useState<RoomId[]>([]), [seen] = useState(() => new MeshBasicMaterial({ map: outside() })), key = useRef<Object3D & { intensity: number; color: Color }>(null), sky = useRef<Mesh>(null);
  const tick = useRef(0), last = useRef<RoomId>('home'), { scene, gl } = useThree();
  // One room at a time is being got ready; the one somebody is waiting for goes first
  const next = [...(going ? [going] : []), ...ORDER].find((id) => !ready.includes(id)), shown = (id: RoomId) => ready.includes(id) || id === next;
  const done = (id: RoomId) => () => setTimeout(() => setReady((r) => (r.includes(id) ? r : [...r, id])), id === 'home' ? 0 : 250);
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { __stage: { gl, scene, groups, looks } }); }, [scene, gl]);
  useFrame(({ scene }, dt) => {
    const s = useStore.getState(), up = s.storey > 0, { at } = player, now = roomAt(at.x, at.z, up) ?? last.current;
    last.current = now;
    const any = DOORS.home.open + DOORS.cabinet.open + DOORS.cinema.open + DOORS.dream.open + DOORS.museum.open + DOORS.lift.open > 0;
    const show: Record<RoomId, boolean> = {
      home: !up && (now === 'home' || DOORS.home.open > 0), cabinet: !up && (now === 'cabinet' || DOORS.cabinet.open > 0), cinema: !up && (now === 'cinema' || DOORS.cinema.open > 0), dream: !up && (now === 'dream' || DOORS.dream.open > 0),
      hall: !up && (now === 'hall' || any), museum: now === 'museum' || (up ? DOORS.lift.open : DOORS.museum.open) > 0, lift: now === 'lift' || DOORS.lift.open > 0,
    };
    for (const id of ORDER) if (groups[id]) groups[id]!.visible = show[id] && READY.has(id);
    if (groups.museum) looks.museum!.shift.z = groups.museum.position.z = museumAt(up);
    if (sky.current) sky.current.visible = show.home;
    const room = looks[now], ease = 1 - Math.exp(-5 * Math.min(dt, 0.1)), dim = room?.dim.value ?? 1;
    if (room) scene.environment = room.env;
    scene.environmentIntensity += (AMBIENT[now] * EVEN * (0.35 + 0.65 * dim) - scene.environmentIntensity) * ease;
    if (key.current) key.current.intensity += (KEY[now] * dim - key.current.intensity) * ease;
    // People move, so their shadow is drawn again all the time; a phone does it on every third frame
    if (strain.tired) { if (tick.current >= 0) { noMoving(gl); tick.current = -1; } }
    else if (groups.home?.visible && ++tick.current % (small ? 3 : 1) === 0) shadeMoving(gl, scene);
    const spot = s.seat !== null ? 'films' : offer(now);
    if (spot !== s.spot || now !== s.room) useStore.setState({ spot, room: now });
  });
  useEffect(() => () => { useStore.setState({ spot: null, seat: null, wide: false }); }, []);
  return (
    <>
      <color attach="background" args={['#0c0b0b']} />
      <mesh ref={sky} material={seen} position={[-19, 5.4, 5]} rotation-y={Math.PI / 2}><planeGeometry args={[44, 20]} /></mesh>
      <directionalLight ref={key as never} position={[-6, 6, 4]} intensity={0.9} color="#ffe9cf" />
      {shown('home') && <Suspense><Shell id="home" onReady={done('home')}>{() => <Home lang={lang} />}</Shell></Suspense>}
      {shown('hall') && <Suspense><Shell id="hall" onReady={done('hall')}>{() => (
        <>
          <Sign text={T('Үй')} at={[-1.2, 1.5, 4.8]} turn={Math.PI / 2} />
          <Sign text={T('Кабинет')} at={[-1.2, 1.5, 11.4]} turn={Math.PI / 2} />
          <Sign text={T('Кинотеатр')} at={[1.2, 1.5, 6.7]} turn={-Math.PI / 2} />
          <Sign text={T('Армандар')} at={[1.2, 1.5, 16]} turn={-Math.PI / 2} />
          <Sign text={T('Музей')} at={[-0.93, 1.5, 19.586]} turn={Math.PI} />
          <Sign text={T('Лифт')} at={[-0.93, 1.5, 0.014]} turn={0} />
        </>
      )}</Shell></Suspense>}
      {shown('hall') && <Suspense><Doors museum={storey > 0} /><LiftNumber storey={storey} /></Suspense>}
      {shown('lift') && <Suspense><Shell id="lift" onReady={done('lift')} /></Suspense>}
      {shown('cinema') && <Suspense><Shell id="cinema" onReady={done('cinema')}>{(room) => <><Screen room={room} /><Pick /></>}</Shell></Suspense>}
      {shown('cabinet') && <Suspense><Shell id="cabinet" onReady={done('cabinet')}>{() => <Office lang={lang} />}</Shell></Suspense>}
      {shown('dream') && <Suspense><Shell id="dream" onReady={done('dream')}>{() => <Dreams lang={lang} />}</Shell></Suspense>}
      {shown('museum') && <Suspense><Shell id="museum" onReady={done('museum')}>{() => <Gallery lang={lang} />}</Shell></Suspense>}
      {music && !calm && <Waves />}
    </>
  );
}

/** Soft rings in front of the cabinet speakers while music plays. */
function Waves() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => { if (ref.current) { ref.current.visible = !useStore.getState().storey && !!groups.cabinet?.visible; ref.current.children.forEach((c, i) => { const k = (clock.elapsedTime * 0.6 + (i % 2) * 0.5) % 1; c.scale.setScalar(0.7 + k * 1.1); ((c as Mesh).material as MeshBasicMaterial).opacity = 0.35 * (1 - k); }); } });
  return <group ref={ref}>{[13.62, 13.62, 10.78, 10.78].map((z, i) => <mesh key={i} position={[-6.2, 0.6, z]} rotation-y={Math.PI / 2}><ringGeometry args={[0.11, 0.118, 40]} /><meshBasicMaterial color="#ffd9a0" transparent depthWrite={false} /></mesh>)}</group>;
}
