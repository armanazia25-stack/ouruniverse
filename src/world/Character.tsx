import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Group, SRGBColorSpace, type Texture, TextureLoader } from 'three';
import type { Look, ProfileId } from '../api';
import { type Block, build } from './voxels';

export const LOOKS: Record<ProfileId, Required<Look>> = {
  alia: { hair: '#5b382a', skin: '#f2c6a5', top: '#f0647f', bottom: '#fff0ea' },
  zangar: { hair: '#3a2f36', skin: '#e3b08a', top: '#2f9c9c', bottom: '#3f4c7a' },
};

function parts(id: ProfileId, l: Required<Look>, photo: boolean) {
  const head: Block[] = [{ at: [0, 0.25, 0], size: [0.5, 0.5, 0.5], color: l.skin }];
  const hair = (at: Block['at'], size: Block['size']) => head.push({ at, size, color: l.hair });
  hair([0, 0.53, 0], [0.56, 0.1, 0.56]);
  hair([0, 0.32, -0.27], [0.56, 0.44, 0.06]);
  if (id === 'alia') {
    hair([0, 0.02, -0.29], [0.52, 0.72, 0.1]);
    hair([-0.27, 0.2, -0.05], [0.06, 0.62, 0.42]);
    hair([0.27, 0.2, -0.05], [0.06, 0.62, 0.42]);
    head.push({ at: [0.24, 0.55, 0.14], size: [0.16, 0.14, 0.16], color: '#ffd166' });
  } else {
    hair([-0.27, 0.4, -0.05], [0.06, 0.26, 0.44]);
    hair([0.27, 0.4, -0.05], [0.06, 0.26, 0.44]);
  }
  if (!photo) {
    hair([0, 0.46, 0.265], [0.52, 0.09, 0.04]);
    for (const x of [-0.12, 0.12]) {
      head.push({ at: [x, 0.25, 0.255], size: [0.08, 0.1, 0.02], color: '#2a1d2e' });
      head.push({ at: [x * 1.4, 0.15, 0.253], size: [0.08, 0.05, 0.02], color: '#ee9a8d' });
    }
    head.push({ at: [0, 0.09, 0.255], size: [0.12, 0.03, 0.02], color: '#b8564f' });
    for (const x of [-0.075, 0.075]) head.push({ at: [x, 0.115, 0.255], size: [0.03, 0.03, 0.02], color: '#b8564f' });
  }
  const arm: Block[] = [
    { at: [0, -0.2, 0], size: [0.18, 0.44, 0.22], color: l.top },
    { at: [0, -0.5, 0], size: [0.17, 0.18, 0.2], color: l.skin },
  ];
  const body: Block[] = [{ at: [0, 0.98, 0], size: [0.5, 0.64, 0.28], color: l.top }];
  if (id === 'alia') {
    body.push({ at: [0, 0.6, 0], size: [0.6, 0.2, 0.4], color: l.top }, { at: [0, 0.46, 0], size: [0.68, 0.1, 0.48], color: l.bottom });
    for (const x of [-0.12, 0.12]) body.push({ at: [x, 0.22, 0], size: [0.18, 0.4, 0.2], color: l.skin }, { at: [x, 0.05, 0.03], size: [0.2, 0.1, 0.28], color: l.bottom });
  } else {
    body.push({ at: [0, 1.24, 0.12], size: [0.28, 0.1, 0.1], color: '#f4efe6' });
    for (const x of [-0.13, 0.13]) body.push({ at: [x, 0.36, 0], size: [0.23, 0.6, 0.26], color: l.bottom }, { at: [x, 0.06, 0.03], size: [0.24, 0.12, 0.34], color: '#f4efe6' });
  }
  return { head: build(head), body: build(body), arm: build(arm) };
}

/** Square photo for the face; until it arrives (or if it fails) the drawn face is used. */
function usePhoto(url?: string): Texture | null {
  const [tex, setTex] = useState<Texture | null>(null);
  useEffect(() => {
    setTex(null);
    if (!url) return;
    let live = true, made: Texture | null = null;
    new TextureLoader().load(url, (t) => {
      if (!live) return t.dispose();
      t.colorSpace = SRGBColorSpace;
      setTex(made = t);
    }, undefined, () => {});
    return () => { live = false; made?.dispose(); };
  }, [url]);
  return tex;
}

interface Props {
  id: ProfileId; look: Look; photo?: string; position: [number, number, number]; turn: number;
  greeting: boolean; onPick?: () => void;
}

export function Character({ id, look, photo, position, turn, greeting, onPick }: Props) {
  const face = usePhoto(photo);
  const l = useMemo(() => ({ ...LOOKS[id], ...look }), [id, look]);
  const g = useMemo(() => parts(id, l, !!face), [id, l, face]);
  useEffect(() => () => { g.head.dispose(); g.body.dispose(); g.arm.dispose(); }, [g]);
  const root = useRef<Group>(null), head = useRef<Group>(null), left = useRef<Group>(null), right = useRef<Group>(null);
  const wave = useRef(0);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + (id === 'alia' ? 0 : 1.7);
    wave.current += ((greeting ? 1 : 0) - wave.current) * Math.min(1, dt * 7);
    const w = wave.current;
    if (root.current) root.current.position.y = position[1] + Math.abs(Math.sin(t * 5)) * 0.1 * w;
    if (head.current) { head.current.rotation.y = Math.sin(t * 0.6) * 0.18 * (1 - w); head.current.position.y = 1.3 + Math.sin(t * 1.8) * 0.012; }
    if (left.current) left.current.rotation.set(Math.sin(t * 1.4) * 0.06, 0, -0.06);
    if (right.current) right.current.rotation.set(-Math.sin(t * 1.4) * 0.06, 0, 0.06 + w * (2.5 + Math.sin(t * 9) * 0.3));
  });

  return (
    <group
      ref={root} position={position} rotation-y={turn}
      onClick={onPick && ((e) => { e.stopPropagation(); onPick(); })}
      onPointerOver={onPick && (() => { document.body.style.cursor = 'pointer'; })}
      onPointerOut={onPick && (() => { document.body.style.cursor = ''; })}
    >
      <mesh geometry={g.body} castShadow><meshLambertMaterial vertexColors /></mesh>
      <group ref={head} position-y={1.3}>
        <mesh geometry={g.head} castShadow><meshLambertMaterial vertexColors /></mesh>
        {face && (
          <mesh position={[0, 0.25, 0.262]}>
            <planeGeometry args={[0.5, 0.5]} />
            <meshBasicMaterial map={face} toneMapped={false} />
          </mesh>
        )}
      </group>
      <group ref={left} position={[-0.34, 1.26, 0]}><mesh geometry={g.arm} castShadow><meshLambertMaterial vertexColors /></mesh></group>
      <group ref={right} position={[0.34, 1.26, 0]}><mesh geometry={g.arm} castShadow><meshLambertMaterial vertexColors /></mesh></group>
    </group>
  );
}
