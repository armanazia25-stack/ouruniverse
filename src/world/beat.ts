import { useStore } from '../store';

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The door opens and the camera goes in; none for people who asked for less motion. */
export const DIVE_SECONDS = calm ? 0 : 4.2;

/** One heartbeat a little faster than once a second: a strong push and a softer echo, 0..1 */
export function pulse(t: number): number {
  if (calm) return 0;
  const p = (t * 1.05) % 1, hit = (at: number, w: number) => Math.exp(-(((p - at) / w) ** 2));
  return hit(0.14, 0.055) + hit(0.38, 0.075) * 0.55;
}
export const inside = () => { const p = useStore.getState().phase; return p === 'choose' || p === 'world'; };
