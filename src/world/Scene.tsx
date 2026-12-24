import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { ACESFilmicToneMapping } from 'three';
import type { ProfileId } from '../api';
import type { Lang } from '../i18n';
import { useStore } from '../store';
import { Camera } from './Camera';
import { Character, type Walker } from './Character';
import { House } from './House';
import { small, WAITING } from './place';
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
    if (!mine) return;
    Object.assign(walkers[mine], { x: player.at.x, y: player.at.y, z: player.at.z, turn: player.facing, air: !player.ground, pace: Math.hypot(player.speed.x, player.speed.z), hidden: player.near });
  });

  return IDS.map((id) => (
    <Suspense key={id}>
      <Character id={id} walker={walkers[id]}
        name={phase === 'world' && id !== mine ? me.profiles?.find((p) => p.id === id)?.name : undefined} photo={avatars[id]}
        greeting={choosing && picked === id} onPick={choosing ? () => set({ picked: id }) : undefined} />
    </Suspense>
  ));
}

/** Draws fewer pixels when the device cannot keep up, so walking stays smooth. */
function Pace() {
  const { setDpr, gl } = useThree(), seen = useRef({ frames: 0, from: 0 });
  useFrame(({ clock }) => {
    const s = seen.current, t = clock.elapsedTime;
    if (++s.frames < 50) return;
    const fps = s.frames / (t - s.from), now = gl.getPixelRatio();
    if (s.from && fps < 34 && now > 0.65) setDpr(Math.max(0.65, now * 0.8));
    s.frames = 0; s.from = t;
  });
  return null;
}

const FILES = ['home.glb', 'home_light.webp', 'sofa.glb', 'velvet.glb', 'chair.glb', 'plant.glb', 'oak.webp', 'oak_n.webp', 'letters.glb', 'lamp.glb', 'boombox.glb'];

export default function Scene({ lang }: { lang: Lang }) {
  const world = useStore((s) => s.phase === 'world');
  // The house is fetched while the person is still typing, so it is there at once after choosing
  useEffect(() => { const t = setTimeout(() => FILES.forEach((f) => fetch(`/world/home/${f}`).catch(() => {})), 2500); return () => clearTimeout(t); }, []);
  return (
    <Canvas dpr={[1, small ? 1.5 : 1.75]} camera={{ fov: 36, near: 0.06, far: 90, position: [0, 1.3, 4.3] }}
      gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.95, powerPreference: 'high-performance' }} aria-hidden>
      {world ? <House lang={lang} /> : <Studio />}
      <Pair />
      <Camera />
      <Pace />
    </Canvas>
  );
}
