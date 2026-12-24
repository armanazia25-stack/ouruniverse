import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ACESFilmicToneMapping } from 'three';
import type { ProfileId } from '../api';
import type { Lang } from '../i18n';
import { useStore } from '../store';
import { Camera } from './Camera';
import { Character, type Walker } from './Character';
import { House } from './House';
import { DOORS, roomAt, small, WAITING } from './place';
import { home, player, walk } from './player';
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
    const { storey, wide } = useStore.getState(), side = roomAt(player.at.x, player.at.z, storey > 0) !== 'cinema' || DOORS.home.open > 0;
    // The one who waits is at home, so seen only from there
    for (const id of IDS) if (id !== mine) walkers[id].hidden = storey > 0 || !side;
    if (!mine) return;
    Object.assign(walkers[mine], { x: player.at.x, y: player.at.y, z: player.at.z, turn: player.facing, air: !player.ground, pace: Math.hypot(player.speed.x, player.speed.z), hidden: player.near || wide });
  });

  return IDS.map((id) => (
    <Suspense key={id}>
      <Character id={id} walker={walkers[id]}
        name={phase === 'world' && id !== mine ? me.profiles?.find((p) => p.id === id)?.name : undefined} photo={avatars[id]}
        greeting={choosing && picked === id} onPick={choosing ? () => set({ picked: id }) : undefined} />
    </Suspense>
  ));
}

/** Draws fewer pixels when the device cannot keep up, so walking stays smooth, and more again when it can. */
function Pace() {
  const { setDpr, gl } = useThree(), seen = useRef({ frames: 0, from: 0, good: 0, drops: 0 }), most = useMemo(() => gl.getPixelRatio(), [gl]);
  useFrame(({ clock }) => {
    const s = seen.current, t = clock.elapsedTime;
    if (++s.frames < 45) return;
    const fps = s.frames / (t - s.from), now = gl.getPixelRatio(), first = !s.from;
    s.frames = 0; s.from = t;
    if (first || document.hidden) return;
    if (fps < 40 && now > 0.7) { s.good = 0; s.drops++; setDpr(Math.max(0.7, now * (fps < 25 ? 0.7 : 0.85))); }
    else if (fps > 56 && now < most && s.drops < 4 && ++s.good > 6) { s.good = 0; setDpr(Math.min(most, now * 1.12)); }
  });
  return null;
}

const FILES = ['hall.glb', 'hall_light.webp', 'marble.webp', 'doors.glb', 'home.glb', 'home_light.webp', 'sofa.glb', 'velvet.glb', 'chair.glb', 'plant.glb', 'oak.webp', 'oak_n.webp', 'letters.glb', 'lamp.glb', 'boombox.glb'];

export default function Scene({ lang }: { lang: Lang }) {
  const [life, setLife] = useState(0);
  // Phones sometimes take the graphics away from a page; then the picture is simply built again
  const world = useStore((s) => s.phase === 'world');
  // The house is fetched while the person is still typing, so it is there at once after choosing
  useEffect(() => { const t = setTimeout(() => FILES.forEach((f) => fetch(`/world/home/${f}`).catch(() => {})), 2500); return () => clearTimeout(t); }, []);
  return (
    <Canvas key={life} onCreated={({ gl }) => {
 gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => setLife((n) => n + 1), 600); }, { once: true }); }} dpr={[1, small ? 1.75 : 2]} camera={{ fov: 36, near: 0.06, far: 90, position: [0, 1.3, 4.3] }}
      gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.95, powerPreference: 'high-performance' }} aria-hidden>
      {world ? <House lang={lang} /> : <Studio />}
      <Pair />
      <Camera />
      <Pace />
    </Canvas>
  );
}
