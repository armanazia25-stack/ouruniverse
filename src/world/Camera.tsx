import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three';
import { useStore } from '../store';
import { calm } from './beat';
import { floorAt, SCREEN, SEATS } from './place';
import { EYES, listen, player, SEATED, sit, taps } from './player';

/** In front of the two people while choosing; then, inside the house, the person's own eyes. */
export function Camera() {
  const { camera, gl, size } = useThree();
  const aim = useRef(new Vector3(0, 1, 0)), was = useRef(''), eyes = useRef(EYES), slow = useRef(0), seatWas = useRef<number | null>(null);
  const to = useMemo(() => new Vector3(), []), at = useMemo(() => new Vector3(), []), way = useMemo(() => new Vector3(), []);
  useEffect(() => listen(gl.domElement), [gl]);

  /** A touch on an armchair sits down there, a touch on the floor walks there. */
  const touch = (cam: PerspectiveCamera) => {
    const p = taps.pop()!, s = useStore.getState(); taps.length = 0;
    if (s.seat !== null || s.riding) return;
    const box = gl.domElement.getBoundingClientRect();
    way.set(((p.x - box.left) / box.width) * 2 - 1, 1 - ((p.y - box.top) / box.height) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    if (s.room === 'cinema') {
      let best = -1, least = Infinity;
      SEATS.forEach((c, i) => {
        at.set(c.x - 0.05, c.y + 0.72, c.z).sub(cam.position); const along = at.dot(way); if (along < 0.3) return;
        const off = Math.sqrt(Math.max(0, at.lengthSq() - along * along)); if (off < 0.36 && along < least) { least = along; best = i; }
      });
      if (best >= 0) { sit(best); return; }
    }
    const up = s.storey > 0;
    for (let d = 0.6; d < 9; d += 0.12) {
      const x = cam.position.x + way.x * d, y = cam.position.y + way.y * d, z = cam.position.z + way.z * d, floor = floorAt(x, z, up);
      if (y < (floor ?? player.at.y) + 0.02) { player.goal = { x, z, near: 0.15, stuck: 0 }; return; }
    }
  };

  useFrame(({ clock }, raw) => {
    const cam = camera as PerspectiveCamera, dt = Math.min(raw, 0.1), t = clock.elapsedTime;
    const { phase, picked, wide, seat } = useStore.getState(), tall = size.width < size.height, fresh = phase !== was.current && (phase === 'world' || was.current === 'world' || !was.current);
    let fov: number;
    if (phase === 'world' && wide) {
      // In front of the big screen, exactly as far as it needs to fit
      fov = 40;
      const half = Math.tan(MathUtils.degToRad(fov / 2)), d = Math.max(SCREEN.high / 2 / half, SCREEN.wide / 2 / half / (size.width / size.height)) * 1.03;
      cam.position.set(SCREEN.x - d, SCREEN.y, SCREEN.z); aim.current.set(SCREEN.x, SCREEN.y, SCREEN.z);
    } else if (phase === 'world') {
      const cp = Math.cos(player.pitch);
      eyes.current = MathUtils.damp(eyes.current, seat === null ? EYES : SEATED, 7, dt);
      if (seat !== seatWas.current) { seatWas.current = seat; slow.current = 0.7; }
      at.set(player.at.x, player.at.y + eyes.current, player.at.z);
      // Sitting down and getting up are one soft movement
      if (slow.current > 0 && !fresh && !calm) { slow.current -= dt; cam.position.lerp(at, slow.current > 0 ? 1 - Math.exp(-9 * dt) : 1); } else cam.position.copy(at);
      way.set(-Math.sin(player.yaw) * cp, -Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
      aim.current.copy(cam.position).add(way);
      fov = tall ? 74 : 64;
    } else {
      const y = tall ? 0.62 : 0.8;
      if (phase === 'choose' && picked) { const x = picked === 'alia' ? -0.42 : 0.42; to.set(x * 0.5, 1.4, tall ? 4.2 : 2.9); at.set(x * (tall ? 0.8 : 0.6), tall ? 0.56 : 0.98, 0); }
      else { const a = calm ? 0 : Math.sin(t * 0.22) * 0.07; to.set(Math.sin(a) * 4.4, 1.3, Math.cos(a) * (tall ? 5.1 : 4.3)); at.set(0, phase === 'choose' ? y : tall ? 0.35 : 0.55, 0); }
      fov = tall ? 45 : 36;
      const k = calm || fresh ? 1 : 1 - Math.exp(-2.6 * dt);
      cam.position.lerp(to, k); aim.current.lerp(at, k);
    }
    if (import.meta.env.DEV) { const l = (window as { __look?: number[] }).__look; if (l) { cam.position.set(l[0]!, l[1]!, l[2]!); aim.current.set(l[3]!, l[4]!, l[5]!); } }
    cam.lookAt(aim.current);
    const f = MathUtils.lerp(cam.fov, fov, calm || fresh ? 1 : 1 - Math.exp(-6 * dt));
    if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    was.current = phase;
    if (taps.length && phase === 'world') { cam.updateMatrixWorld(); touch(cam); }
  });
  return null;
}
