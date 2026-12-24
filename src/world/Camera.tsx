import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three';
import { useStore } from '../store';
import { calm } from './beat';
import { openAt, SCREEN } from './place';
import { listen, player } from './player';

/** In front of the two people while choosing; then, at once, inside the house behind one's own shoulder. */
export function Camera() {
  const { camera, gl, size } = useThree();
  const aim = useRef(new Vector3(0, 1, 0)), was = useRef(''), far = useRef(player.far);
  const to = useMemo(() => new Vector3(), []), at = useMemo(() => new Vector3(), []), way = useMemo(() => new Vector3(), []);
  useEffect(() => listen(gl.domElement), [gl]);

  useFrame(({ clock }, raw) => {
    const cam = camera as PerspectiveCamera, dt = Math.min(raw, 0.1), t = clock.elapsedTime;
    const { phase, picked, wide, storey } = useStore.getState(), up = storey > 0, tall = size.width < size.height, fresh = phase !== was.current && (phase === 'world' || was.current === 'world' || !was.current);
    let fov: number;
    if (phase === 'world' && wide) {
      // In front of the big screen, exactly as far as it needs to fit
      fov = 40;
      const half = Math.tan(MathUtils.degToRad(fov / 2)), d = Math.max(SCREEN.high / 2 / half, SCREEN.wide / 2 / half / (size.width / size.height)) * 1.03;
      cam.position.set(SCREEN.x - d, SCREEN.y, SCREEN.z); aim.current.set(SCREEN.x, SCREEN.y, SCREEN.z); far.current = 0;
    } else if (phase === 'world') {
      const cp = Math.cos(player.pitch), sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), eyes = player.far < 0.5;
      const side = eyes ? 0 : tall ? 0.12 : 0.34;
      at.set(player.at.x, player.at.y + 1.56, player.at.z);
      if (openAt(at.x + cos * (side + 0.15), at.y, at.z - sin * (side + 0.15), up)) { at.x += cos * side; at.z -= sin * side; }
      way.set(sin * cp, Math.sin(player.pitch), cos * cp);
      // Walls, floors and ceilings bring the camera closer; it never looks through them
      const want = player.far * (tall ? 1.1 : 1); let d = 0;
      while (d < want && openAt(at.x + way.x * (d + 0.12), at.y + way.y * (d + 0.12), at.z + way.z * (d + 0.12), up)) d += 0.06;
      d = Math.min(d, want);
      far.current = fresh || d < far.current ? d : far.current + (d - far.current) * (1 - Math.exp(-6 * dt));
      cam.position.copy(at).addScaledVector(way, far.current);
      aim.current.copy(at).addScaledVector(way, -2);
      player.near = far.current < 0.55;
      fov = tall ? 72 : 62;
    } else {
      const y = tall ? 0.62 : 0.8;
      if (phase === 'choose' && picked) { const x = picked === 'alia' ? -0.42 : 0.42; to.set(x * 0.5, 1.4, tall ? 4.2 : 2.9); at.set(x * (tall ? 0.8 : 0.6), tall ? 0.56 : 0.98, 0); }
      else { const a = calm ? 0 : Math.sin(t * 0.22) * 0.07; to.set(Math.sin(a) * 4.4, 1.3, Math.cos(a) * (tall ? 5.1 : 4.3)); at.set(0, phase === 'choose' ? y : tall ? 0.35 : 0.55, 0); }
      fov = tall ? 45 : 36;
      const k = calm || fresh ? 1 : 1 - Math.exp(-2.6 * dt);
      cam.position.lerp(to, k); aim.current.lerp(at, k);
    }
    cam.lookAt(aim.current);
    const f = MathUtils.lerp(cam.fov, fov, calm || fresh ? 1 : 1 - Math.exp(-4 * dt));
    if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    was.current = phase;
  });
  return null;
}
