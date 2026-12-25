import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ACESFilmicToneMapping } from 'three';
import type { ProfileId } from '../api';
import type { Lang } from '../i18n';
import { useStore } from '../store';
import { Camera } from './Camera';
import { Character, type Walker } from './Character';
import { House } from './House';
import { DOORS, READY, small, WAITING } from './place';
import { home, walk } from './player';
import { Studio } from './Studio';

const IDS: ProfileId[] = ['alia', 'zangar'];

/** Both people. The one who signed in walks; the other waits by the fire. */
function Pair() {
  const { me, phase, picked, avatars, set } = useStore();
  const mine = phase === 'world' ? me.profile : null, choosing = phase === 'choose';
  const walkers = useMemo<Record<ProfileId, Walker>>(() => {
    const w = (): Walker => ({ x: 0, y: 0, z: 0, turn: 0, pace: 0, air: false, hidden: false });
    return { alia: w(), zangar: w() };
  }, []);

  useMemo(() => {
    if (phase === 'world') home();
    for (const id of IDS) {
      const side = id === 'alia' ? -1 : 1, inside = phase === 'world';
      Object.assign(walkers[id], { x: inside ? WAITING.x + (me.profile ? 0 : side * 0.35) : side * 0.42, y: 0, z: inside ? WAITING.z : 0, turn: inside ? 0.25 : -side * 0.1, pace: 0, air: false, hidden: false });
    }
  }, [phase, me.profile, walkers]);

  useFrame((_, dt) => {
    if (phase !== 'world') return;
    walk(Math.min(dt, 0.05), IDS.filter((id) => id !== mine).map((id) => walkers[id]));
    const { storey, room } = useStore.getState(), away = storey > 0 || !(room === 'home' || DOORS.home.open > 0) || !READY.has('home');
    // The one who waits is at home, so seen only from there
    for (const id of IDS) if (id !== mine) walkers[id].hidden = away;
  });

  // Inside, everyone looks through their own eyes, so one's own body is not drawn at all
  return IDS.filter((id) => id !== mine).map((id) => (
    <Suspense key={id}>
      <Character id={id} walker={walkers[id]}
        name={phase === 'world' && id !== mine ? me.profiles?.find((p) => p.id === id)?.name : undefined} photo={avatars[id]}
        greeting={choosing && picked === id} onPick={choosing ? () => set({ picked: id }) : undefined} />
    </Suspense>
  ));
}

/** Draws fewer pixels when the device cannot keep up for a while, so walking stays smooth. Short hitches while a room loads do not count. */
function Pace() {
  const { setDpr, gl } = useThree(), seen = useRef<number[]>([]), wait = useRef(0), good = useRef(0), most = useMemo(() => gl.getPixelRatio(), [gl]);
  useFrame((_, dt) => {
    if (document.hidden || !READY.has('hall')) return;
    const s = seen.current; s.push(dt); if (s.length < 60) return;
    const usual = s.sort((a, b) => a - b)[36]!, now = gl.getPixelRatio(); s.length = 0;
    if (wait.current-- > 0) return;
    if (usual > 1 / 38 && now > 0.8) { good.current = 0; wait.current = 1; setDpr(Math.max(0.8, now * (usual > 1 / 24 ? 0.72 : 0.86))); }
    else if (usual < 1 / 55 && now < most && ++good.current > 8) { good.current = -30; wait.current = 1; setDpr(Math.min(most, now * 1.12)); }
  });
  return null;
}

const FILES = ['home_env.webp', 'hall_env.webp', 'cloth_n.webp', 'plaster_n.webp', 'hall.glb', 'hall_light.webp', 'marble.webp', 'doors.glb', 'home.glb', 'home_light.webp', 'sofa.glb', 'velvet.glb', 'chair.glb', 'plant.glb', 'oak.webp', 'oak_n.webp', 'letters.glb', 'lamp.glb', 'boombox.glb'];

export default function Scene({ lang }: { lang: Lang }) {
  const [life, setLife] = useState(0);
  // Phones sometimes take the graphics away from a page; then the picture is simply built again
  const world = useStore((s) => s.phase === 'world');
  // The house is fetched while the person is still typing, so it is there at once after choosing
  useEffect(() => { const t = setTimeout(() => FILES.forEach((f) => fetch(`/world/home/${f}`).catch(() => {})), 2500); return () => clearTimeout(t); }, []);
  return (
    <Canvas key={life} onCreated={({ gl }) => {
 gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => setLife((n) => n + 1), 600); }, { once: true }); }} dpr={[1, small ? 1.6 : 2]} camera={{ fov: 36, near: 0.06, far: 90, position: [0, 1.3, 4.3] }}
      gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.95, powerPreference: 'high-performance' }} aria-hidden>
      {world ? <House lang={lang} /> : <Studio />}
      <Pair />
      <Camera />
      <Pace />
    </Canvas>
  );
}
