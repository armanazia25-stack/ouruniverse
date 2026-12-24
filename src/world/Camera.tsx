import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three';
import { useStore } from '../store';
import { clear, DOOR, PAIR_Z } from './place';
import { listen, player } from './player';
import { calm, DIVE_SECONDS } from './beat';

/** Moves through the story: the closed valve, through it into the hall, the two people, and then the person's own eyes. */
export function Camera() {
  const { camera, gl, size } = useThree();
  const aim = useRef(new Vector3(0, 2, 0)), since = useRef(0), was = useRef(''), blend = useRef(0), far = useRef(player.far);
  const to = useMemo(() => new Vector3(), []), at = useMemo(() => new Vector3(), []);
  useEffect(() => listen(gl.domElement), [gl]);

  useFrame(({ clock }, raw) => {
    const cam = camera as PerspectiveCamera, dt = Math.min(raw, 0.1), t = clock.elapsedTime;
    const { phase, picked } = useStore.getState(), tall = size.width < size.height;
    const fresh = phase !== was.current;
    if (fresh) since.current = t;
    let fov = tall ? 62 : 45, pull = 2;

    if (phase === 'world') {
      if (fresh) { blend.current = calm || was.current === 'loading' || !was.current ? 1 : 0; player.yaw = Math.atan2(player.at.x, player.at.z); }
      blend.current = Math.min(1, blend.current + dt / 1.8);
      far.current += (player.far - far.current) * (1 - Math.exp(-9 * dt));
      let d = far.current * (tall ? 1.25 : 1); const cp = Math.cos(player.pitch), sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      at.set(player.at.x, player.at.y + 1.55, player.at.z);
      const side = Math.min(1, d / 3) * (tall ? 0.1 : 0.42);
      at.x += cos * side; at.z -= sin * side;
      // Near a wall the camera comes closer instead of going through it
      while (d > 0.5 && !clear(at.x + sin * cp * d, at.z + cos * cp * d, 2.9)) d -= 0.15;
      to.set(at.x + sin * cp * d, at.y + Math.sin(player.pitch) * d + 0.05, at.z + cos * cp * d);
      to.y = Math.max(to.y, 0.25);
      if (d > 0.3) at.addScaledVector(to, -1).normalize().multiplyScalar(4).add(to);
      else at.set(to.x - sin * cp, to.y - Math.sin(player.pitch), to.z - cos * cp);
      fov = tall ? 68 : 58;
      const k = blend.current;
      if (k < 1) {
        const e = 1 - Math.exp(-(1.5 + k * k * 22) * dt);
        cam.position.lerp(to, e); aim.current.lerp(at, e);
      } else { cam.position.copy(to); aim.current.copy(at); }
      cam.lookAt(aim.current);
    } else {
      const wide = { z: tall ? 14.1 : 13.4, y: tall ? 2 : 1.75, aim: tall ? 4.1 : 4.15, fov: tall ? 80 : 68 };
      if (phase === 'dive') {
        // Wait for the leaflets to move, slip through the middle, and look up at the heart
        const k = Math.min(1, (t - since.current) / (DIVE_SECONDS || 1)), e = MathUtils.smootherstep(k, 0.12, 1), rise = MathUtils.smoothstep(k, 0.5, 1);
        to.set(0, MathUtils.lerp(DOOR.y, wide.y, e), MathUtils.lerp(tall ? 23.4 : 21.6, wide.z, e));
        at.set(0, MathUtils.lerp(DOOR.y, wide.aim, rise), 0); fov = MathUtils.lerp(fov, wide.fov, rise); pull = 6;
      } else if (phase === 'choose') {
        if (picked) {
          const x = picked === 'alia' ? -0.42 : 0.42;
          to.set(x * 0.6, 1.5, PAIR_Z + (tall ? 3.1 : 2.7)); at.set(x * (tall ? 1 : 0.8), tall ? 0.45 : 1.02, PAIR_Z); fov = tall ? 58 : 45;
        } else { to.set(calm ? 0 : Math.sin(t * 0.12) * 0.5, wide.y, wide.z); at.set(0, wide.aim, 0); fov = wide.fov; }
      } else {
        to.set(calm ? 0 : Math.sin(t * 0.25) * 0.18, DOOR.y + (calm ? 0 : Math.sin(t * 0.33) * 0.1), tall ? 23.4 : 21.6); at.set(0, tall ? DOOR.y - 1.1 : DOOR.y, DOOR.z);
      }
      const k = calm || !was.current ? 1 : 1 - Math.exp(-pull * dt);
      cam.position.lerp(to, k); aim.current.lerp(at, k); cam.lookAt(aim.current);
    }
    const f = MathUtils.lerp(cam.fov, fov, calm || !was.current ? 1 : 1 - Math.exp(-3 * dt));
    if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    was.current = phase;
  });
  return null;
}
