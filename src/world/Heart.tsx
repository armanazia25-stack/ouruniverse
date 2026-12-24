import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CatmullRomCurve3, type Group, type PointLight, TubeGeometry, Vector3 } from 'three';
import { pulse } from './beat';
import { dress, useModel } from './models';
import { HEART_Y } from './place';
import { tissue, useTissue } from './tissue';

/** A real human heart, beating. The same shape a surgeon sees, with its own arteries and veins. */
export function Heart() {
  const { scene } = useModel('body/heart'), { flesh } = useTissue();
  const beat = useRef<Group>(null), light = useRef<PointLight>(null);
  const model = useMemo(() => dress(scene, (name, unit) => {
    if (name === 'wall') return tissue(flesh, { scale: 0.42, depth: 0.42, mottle: 0.45, rough: 0.4, wet: 0.7, glow: 0.08, unit });
    if (name === 'coronary' || name === 'cardiacvein') return tissue(flesh, { scale: 0.8, depth: 0.2, mottle: 0.3, rough: 0.3, wet: 0.6, unit });
    return tissue(flesh, { scale: 0.3, depth: 0.35, mottle: 0.5, rough: 0.4, wet: 0.5, glow: 0.12, unit });
  }), [scene, flesh]);
  // The upper vena cava goes on into the dark above
  const up = useMemo(() => {
    const g = new TubeGeometry(new CatmullRomCurve3([[-2.05, 3.6, 0.35], [-2.1, 5.2, 0.3], [-1.7, 9, -0.4], [-1.9, 16, -1.5], [-1.2, 27, -3]].map(([x, y, z]) => new Vector3(x, y, z))), 50, 0.62, 20);
    return { g, m: tissue(flesh, { scale: 0.3, depth: 0.35, mottle: 0.5, rough: 0.4, wet: 0.5, glow: 0.12, color: '#2b1f45', vertexColors: false }) };
  }, [flesh]);

  useFrame(({ clock }) => {
    const p = pulse(clock.elapsedTime);
    // A beat squeezes the heart and twists it slightly, like the real muscle does
    beat.current?.scale.set(1 - p * 0.022, 1 - p * 0.012, 1 - p * 0.03);
    if (beat.current) beat.current.rotation.y = p * 0.022;
    if (light.current) light.current.intensity = 9 + p * 20;
  });
  return (
    <group position-y={HEART_Y}>
      <group ref={beat}><primitive object={model} /></group>
      <mesh geometry={up.g} material={up.m} castShadow />
      <pointLight ref={light} position={[0.4, 0.4, 5]} color="#ff7a5c" distance={16} decay={1.8} />
    </group>
  );
}
