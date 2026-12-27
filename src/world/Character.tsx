import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type AnimationAction, AnimationMixer, CanvasTexture, type Group, type Mesh, type Material, SRGBColorSpace, TextureLoader } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ProfileId } from '../api';
import { useModel } from './models';
import { casts, dress } from './skin';
import { shade } from './Studio';
import { MOVING } from './sun';

/** Where a person is and what they are doing. Changed every frame from outside. */
export interface Walker { x: number; y: number; z: number; turn: number; pace: number; air: boolean; hidden: boolean }

interface Props { id: ProfileId; walker: Walker; name?: string; photo?: string; greeting: boolean; onPick?: () => void;
  /** Only the shadow is seen: this is the person looking. */
  own?: boolean }

/** Name, and the photo when there is one, floating above the other person. */
function useTag(name?: string, photo?: string) {
  const tag = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
    return { c, t };
  }, []);
  useEffect(() => {
    if (!name) return;
    let live = true;
    const draw = (img?: HTMLImageElement) => {
      const x = tag.c.getContext('2d')!; x.clearRect(0, 0, 512, 256);
      if (img) {
        x.save(); x.beginPath(); x.arc(256, 88, 80, 0, 7); x.clip(); x.drawImage(img, 176, 8, 160, 160); x.restore();
        x.lineWidth = 5; x.strokeStyle = '#fff6ea'; x.beginPath(); x.arc(256, 88, 80, 0, 7); x.stroke();
      }
      x.font = '600 50px "Golos Text Variable", sans-serif'; x.textAlign = 'center';
      const wide = Math.min(470, x.measureText(name).width) + 40;
      x.fillStyle = 'rgba(255,253,251,.92)'; x.beginPath(); x.roundRect(256 - wide / 2, 180, wide, 70, 18); x.fill();
      x.fillStyle = '#2a2430'; x.fillText(name, 256, 232, 470);
      tag.t.needsUpdate = true;
    };
    draw();
    if (photo) { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => live && draw(img); img.src = photo; }
    return () => { live = false; };
  }, [name, photo, tag]);
  return tag.t;
}

export function Character({ id, walker, name, photo, greeting, onPick, own = false }: Props) {
  const gltf = useModel(`people/${id}`), pores = useLoader(TextureLoader, '/world/people/skin_n.webp');
  const { body, mixer, acts } = useMemo(() => {
    const body = clone(gltf.scene) as Group, mixer = new AnimationMixer(body);
    body.traverse((o) => {
      const m = o as Mesh; if (!m.isMesh) return;
      const name = (m.material as Material).name;
      m.frustumCulled = false; dress(m, id, pores); m.castShadow = m.receiveShadow = true;
      if (own || /Teeth|Tongue/.test(name)) m.layers.set(own && casts(name) ? MOVING : 9); // teeth are behind closed lips
      else if (casts(name)) m.layers.enable(MOVING);
    });
    const acts: Record<string, AnimationAction> = {};
    for (const clip of gltf.animations) { const a = mixer.clipAction(clip); a.play(); a.setEffectiveWeight(clip.name === 'idle' ? 1 : 0); acts[clip.name] = a; }
    mixer.setTime(id === 'alia' ? 0 : 1.3);
    return { body, mixer, acts };
  }, [gltf, id, own, pores]);
  useEffect(() => () => { mixer.stopAllAction(); }, [mixer]);
  const root = useRef<Group>(null), weight = useRef<Record<string, number>>({ idle: 1 });
  const tag = useTag(name, photo);

  useFrame((_, dt) => {
    const w = walker, r = root.current;
    if (!r) return;
    r.position.set(w.x, w.y, w.z); r.rotation.y = w.turn; r.visible = !w.hidden; if (w.hidden) return;
    const run = Math.min(1, Math.max(0, (w.pace - 2.8) / 1.8)), go = Math.min(1, w.pace / 1.1);
    const want: Record<string, number> = { idle: 1 - go, walk: go * (1 - run), run: go * run, wave: 0 };
    if (greeting && acts.wave) { want.wave = 1; want.idle = 0; }
    for (const [k, a] of Object.entries(acts)) {
      const v = (weight.current[k] ?? 0) + ((want[k] ?? 0) - (weight.current[k] ?? 0)) * (1 - Math.exp(-9 * dt));
      weight.current[k] = v; a.setEffectiveWeight(v);
    }
    // Steps keep pace with the ground
    if (acts.walk) acts.walk.timeScale = w.air ? 0.25 : Math.max(0.6, w.pace / 1.45);
    if (acts.run) acts.run.timeScale = w.air ? 0.25 : Math.max(0.7, w.pace / 4.2);
    mixer.update(Math.min(dt, 0.1));
  });

  return (
    <group ref={root} onClick={onPick && ((e) => { e.stopPropagation(); onPick(); })}
      onPointerOver={onPick && (() => { document.body.style.cursor = 'pointer'; })} onPointerOut={onPick && (() => { document.body.style.cursor = ''; })}>
      <primitive object={body} />
      {!own && <mesh rotation-x={-Math.PI / 2} position-y={0.024} renderOrder={1}><planeGeometry args={[0.86, 0.86]} /><meshBasicMaterial map={shade()} transparent depthWrite={false} toneMapped={false} /></mesh>}
      {name && <sprite position-y={photo ? 2.2 : 2.06} scale={[0.9, 0.45, 1]}><spriteMaterial map={tag} transparent depthWrite={false} fog={false} toneMapped={false} /></sprite>}
    </group>
  );
}
