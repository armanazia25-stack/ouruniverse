import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  type BufferAttribute, BufferGeometry, CircleGeometry, CubeCamera, CylinderGeometry, Float32BufferAttribute, type Group, HalfFloatType,
  type InstancedMesh, LatheGeometry, MeshStandardMaterial, Object3D, PMREMGenerator, Vector2, Vector3, WebGLCubeRenderTarget,
} from 'three';
import { useStore } from '../store';
import type { Lang } from '../i18n';
import { calm, DIVE_SECONDS, pulse } from './beat';
import { dress, useModel } from './models';
import { CAGE_Z, DOOR, random, small } from './place';
import { tissue, useTissue } from './tissue';

/** Ribs, spine and the muscle between them: the walls and the ceiling. */
export function Cage() {
  const { scene } = useModel('body/cage'), { fibre, flesh, bone } = useTissue();
  const model = useMemo(() => dress(scene, (name, unit) => {
    if (name === 'shell') return tissue(fibre, { scale: 0.09, depth: 0.9, mottle: 0.9, rough: 0.5, wet: 0.35, glow: 0.3, unit, door: DOOR });
    if (name === 'greataorta') return tissue(flesh, { scale: 0.12, depth: 0.4, rough: 0.4, wet: 0.5, glow: 0.12, unit });
    return tissue(bone, { scale: 0.22, depth: 0.32, mottle: 0.35, rough: 0.55, unit });
  }), [scene, fibre, flesh, bone]);
  const floor = useMemo(() => ({
    g: new CircleGeometry(36, 64).rotateX(-Math.PI / 2),
    m: tissue(flesh, { scale: 0.11, depth: 0.22, mottle: 0.75, rough: 0.34, wet: 1, glow: 0.02, color: '#3a0b10', vertexColors: false }),
  }), [flesh]);
  return (
    <>
      <primitive object={model} position-z={CAGE_Z} />
      <mesh geometry={floor.g} material={floor.m} position-z={CAGE_Z} receiveShadow />
    </>
  );
}

const LEAVES = 3, AROUND = 26, DEEP = 14;

/** The door is a heart valve: three thin leaflets that fold back when the password is right. */
export function Door() {
  const { flesh, fibre } = useTissue(), open = useRef(-1);
  const phase = useStore((s) => s.phase);
  const leaf = useMemo(() => {
    const g = new BufferGeometry(), index: number[] = [];
    for (let i = 0; i < AROUND; i++) for (let j = 0; j < DEEP; j++) { const a = i * (DEEP + 1) + j, b = a + DEEP + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    g.setAttribute('position', new Float32BufferAttribute((AROUND + 1) * (DEEP + 1) * 3, 3).setUsage(35048)); g.setIndex(index);
    return { g, m: tissue(flesh, { scale: 0.42, depth: 0.45, mottle: 0.55, rough: 0.38, wet: 0.7, glow: 0.5, color: '#b86a58', vertexColors: false }) };
  }, [flesh]);
  const tube = useMemo(() => {
    const g = new CylinderGeometry(1, 1, 20, 72, 120, true).rotateX(Math.PI / 2).translate(0, 0, 10), p = g.attributes.position as BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), a = Math.atan2(p.getY(i), p.getX(i));
      const r = DOOR.r + 0.05 + 0.5 * (1 - Math.exp(-z * 0.8)) + (0.05 * Math.sin(z * 4.2 + Math.sin(a * 2)) + 0.07 * Math.sin(a * 5 + z * 0.6)) * Math.min(1, z);
      p.setXY(i, Math.cos(a) * r, Math.sin(a) * r);
    }
    g.computeVertexNormals();
    return { g, m: tissue(fibre, { scale: 0.22, depth: 0.7, mottle: 0.7, rough: 0.42, wet: 0.7, glow: 0.3, color: '#8f2a20', vertexColors: false }) };
  }, [fibre]);
  const ring = useMemo(() => tissue(flesh, { scale: 0.5, depth: 0.4, rough: 0.4, wet: 0.6, glow: 0.2, color: '#b0604c', vertexColors: false }), [flesh]);

  const shape = (o: number, t: number) => {
    const p = leaf.g.attributes.position as BufferAttribute, wide = (Math.PI * 2) / LEAVES;
    for (let i = 0; i <= AROUND; i++) {
      const u = i / AROUND, a = (u - 0.5) * wide, belly = Math.sin(u * Math.PI);
      for (let j = 0; j <= DEEP; j++) {
        const d = j / DEEP, wave = Math.sin(t * 1.6 + u * 5) * 0.012 * d;
        // Closed: the leaflets meet in the middle and hang like small cups. Open: they lie along the wall.
        const r0 = DOOR.r * (1 - d), z0 = -Math.sin(d * Math.PI * 0.8) * 0.75 * belly ** 0.6 - 0.12 * d;
        const r1 = DOOR.r * (1 - 0.13 * d * belly), z1 = -d * 1.9 * (0.25 + 0.75 * belly);
        const r = r0 + (r1 - r0) * o, z = z0 + (z1 - z0) * o + wave;
        p.setXYZ(i * (DEEP + 1) + j, Math.cos(a) * r, Math.sin(a) * r, z);
      }
    }
    p.needsUpdate = true; leaf.g.computeVertexNormals();
  };
  useLayoutEffect(() => shape(0, 0), []);
  useFrame(({ clock }, dt) => {
    const go = phase === 'dive' || phase === 'choose' || phase === 'world';
    const before = open.current < 0 ? (go && phase !== 'dive' ? 1 : 0) : open.current;
    const next = go ? Math.min(1, before + Math.min(dt, 0.1) / (DIVE_SECONDS ? 1.7 : 0.01)) : Math.max(0, before - dt / 1.2);
    if (next === open.current && (go || calm)) return;
    open.current = next;
    shape(next * next * (3 - 2 * next) + (go ? 0 : pulse(clock.elapsedTime) * 0.035), clock.elapsedTime);
  });
  return (
    <group position={[0, DOOR.y, DOOR.z]}>
      {[0, 1, 2].map((i) => <mesh key={i} geometry={leaf.g} material={leaf.m} rotation-z={Math.PI / 2 + (i * Math.PI * 2) / 3} frustumCulled={false} />)}
      <mesh geometry={tube.g} material={tube.m} />
      <mesh material={ring}><torusGeometry args={[DOOR.r + 0.12, 0.2, 18, 90]} /></mesh>
      <pointLight position={[0, 1.1, 7.5]} color="#ffd8bd" intensity={9} distance={16} decay={1.6} />
      <pointLight position={[0, 0.2, -2.6]} color="#ff8a5e" intensity={22} distance={9} decay={1.6} />
    </group>
  );
}

/** Red blood cells on their way, slowly turning. */
export function Cells() {
  const ref = useRef<InstancedMesh>(null), n = small ? 34 : 90;
  const { g, m, all } = useMemo(() => {
    const r = random(4), pts = [[0, 0.028], [0.05, 0.03], [0.1, 0.05], [0.16, 0.07], [0.2, 0.062], [0.23, 0.03], [0.235, 0], [0.23, -0.03], [0.2, -0.062], [0.16, -0.07], [0.1, -0.05], [0.05, -0.03], [0, -0.028]];
    return {
      g: new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 26),
      m: new MeshStandardMaterial({ color: '#8c0d10', roughness: 0.32, emissive: '#5c0506', emissiveIntensity: 0.55 }),
      all: Array.from({ length: n }, (_, i) => {
        const tunnel = i < n * 0.3, a = r() * 6.28, d = tunnel ? 0.9 + r() * 1.2 : 5 + r() * 15;
        return { tunnel, a, d, h: tunnel ? 0 : 1.2 + r() * 11, z: r(), s: (tunnel ? 0.35 : 0.5) + r() * 0.5, v: 0.4 + r() * 0.6, spin: new Vector3(r() - 0.5, r() - 0.5, r() - 0.5) };
      }),
    };
  }, [n]);
  const o = useMemo(() => new Object3D(), []);
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime;
    all.forEach((c, i) => {
      if (c.tunnel) o.position.set(Math.cos(c.a + t * 0.04) * c.d, DOOR.y + Math.sin(c.a + t * 0.04) * c.d, DOOR.z + 0.9 + (((c.z - t * 0.012 * c.v) % 1) + 1) % 1 * 12);
      else { const a = c.a + t * 0.018 * c.v; o.position.set(Math.cos(a) * c.d, c.h + Math.sin(t * 0.3 * c.v + i) * 0.5, Math.sin(a) * c.d * 0.6 - 1); }
      o.rotation.set(c.spin.x * t + i, c.spin.y * t, c.spin.z * t + i * 2); o.scale.setScalar(c.s); o.updateMatrix();
      ref.current?.setMatrixAt(i, o.matrix);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[g, m, n]} frustumCulled={false} />;
}

/** "2007" and the welcome, in gold above the heart. */
export function Welcome({ lang }: { lang: Lang }) {
  const { scene } = useModel('body/letters'), ref = useRef<Group>(null);
  const gold = useMemo(() => new MeshStandardMaterial({ color: '#f2b35e', metalness: 1, roughness: 0.24, emissive: '#7a3a08', emissiveIntensity: 0.55 }), []);
  const parts = useMemo(() => dress(scene, () => gold), [scene, gold]);
  useEffect(() => { for (const n of ['kk', 'ru', 'en']) { const o = parts.getObjectByName(n); if (o) o.visible = n === lang; } }, [parts, lang]);
  const wide = useThree((s) => s.size.width > s.size.height);
  useLayoutEffect(() => {
    for (const [n, y, s] of [['year', 1.05, 1], ['kk', 0, 1], ['ru', 0, wide ? 1 : 0.72], ['en', 0, 1]] as const) {
      const o = parts.getObjectByName(n);
      if (o) { o.userData.base ??= { s: o.scale.clone(), p: o.position.clone() }; const b = o.userData.base; o.scale.copy(b.s).multiplyScalar(s); o.position.copy(b.p).multiplyScalar(s); o.position.y += y; }
    }
  }, [parts, wide]);
  useFrame(({ clock }) => { if (ref.current && !calm) ref.current.position.y = 8.45 + Math.sin(clock.elapsedTime * 0.7) * 0.05; });
  return <group ref={ref} position={[0, 8.45, 3.4]} scale={wide ? 0.9 : 0.82}><primitive object={parts} /></group>;
}

/** Light: warm from above and in front, red from behind the walls. Wet surfaces reflect the hall itself. */
export function Light() {
  const { gl, scene } = useThree(), frames = useRef(0);
  useFrame(() => {
    if (++frames.current !== 3) return;
    const target = new WebGLCubeRenderTarget(small ? 128 : 256, { type: HalfFloatType }), eye = new CubeCamera(0.3, 120, target), make = new PMREMGenerator(gl);
    eye.position.set(1.5, 2.6, 9.5);
    eye.update(gl, scene);
    scene.environment = make.fromCubemap(target.texture).texture; scene.environmentIntensity = 0.75;
    make.dispose(); target.dispose();
  });
  return (
    <>
      <color attach="background" args={['#120304']} />
      <fog attach="fog" args={['#1a0506', 12, 58]} />
      <hemisphereLight args={['#ffd9c6', '#3a0d0c', 0.42]} />
      <directionalLight position={[6, 19, 15]} color="#ffeede" intensity={2.7} castShadow={!small} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} shadow-normalBias={0.04} shadow-radius={5}>
        <orthographicCamera attach="shadow-camera" args={[-12, 12, 13, -10, 2, 46]} />
      </directionalLight>
      <directionalLight position={[-9, 7, -12]} color="#b3bcf5" intensity={0.6} />
      <pointLight position={[0, 2.6, 10.4]} color="#ffe9d8" intensity={11} distance={8} decay={1.5} />
      <pointLight position={[0, 21, -9]} color="#ffb98a" intensity={260} distance={46} decay={1.7} />
      <pointLight position={[-15, 3, -6]} color="#ff4a34" intensity={46} distance={26} decay={1.6} />
      <pointLight position={[15, 3, -6]} color="#ff4a34" intensity={46} distance={26} decay={1.6} />
    </>
  );
}
