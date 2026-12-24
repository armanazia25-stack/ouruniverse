import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { ACESFilmicToneMapping } from 'three';
import type { ProfileId } from '../api';
import type { Lang } from '../i18n';
import { useStore } from '../store';
import { Camera } from './Camera';
import { Character, type Walker } from './Character';
import { Cage, Cells, Door, Light, Welcome } from './Hall';
import { Heart } from './Heart';
import { PAIR_Z, small, START } from './place';
import { player, walk } from './player';

const IDS: ProfileId[] = ['alia', 'zangar'];

/** Both people. The one who signed in walks; the other waits near the heart. */
function Pair() {
  const { me, phase, picked, avatars, set } = useStore();
  const mine = phase === 'world' ? me.profile : null, choosing = phase === 'choose';
  const walkers = useMemo<Record<ProfileId, Walker>>(() => ({
    alia: { x: -0.42, z: PAIR_Z, turn: 0.1, pace: 0, air: false, y: null, hidden: false },
    zangar: { x: 0.42, z: PAIR_Z, turn: -0.1, pace: 0, air: false, y: null, hidden: false },
  }), []);

  useEffect(() => {
    for (const id of IDS) {
      const w = walkers[id];
      if (phase === 'world') {
        if (id !== me.profile) Object.assign(w, { x: me.profile ? -START.x : id === 'alia' ? -0.5 : 0.5, z: me.profile ? PAIR_Z : 6, turn: me.profile ? 0.5 : 0, y: null, pace: 0, air: false, hidden: false });
      } else Object.assign(w, { x: id === 'alia' ? -0.42 : 0.42, z: PAIR_Z, turn: id === 'alia' ? 0.1 : -0.1, y: null, pace: 0, air: false, hidden: false });
    }
  }, [phase, me.profile, walkers]);

  useFrame((_, dt) => {
    if (phase !== 'world') return;
    walk(Math.min(dt, 0.05), IDS.filter((id) => id !== mine).map((id) => walkers[id]));
    if (!mine) return;
    const w = walkers[mine];
    w.x = player.at.x; w.z = player.at.z; w.y = player.at.y; w.turn = player.facing; w.air = !player.ground;
    w.pace = Math.hypot(player.speed.x, player.speed.z); w.hidden = player.far < 0.5;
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

export default function Scene({ lang }: { lang: Lang }) {
  return (
    <Canvas shadows={!small} dpr={[1, small ? 1.5 : 1.75]} camera={{ fov: 45, near: 0.08, far: 140, position: [0, 2.1, 21.6] }}
      gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1, powerPreference: 'high-performance' }} aria-hidden>
      <Suspense><Cage /><Door /><Heart /><Cells /><Welcome lang={lang} /><Light /></Suspense>
      <Pair />
      <Camera />
      <Pace />
    </Canvas>
  );
}
