/** The hall is the inside of a chest: real anatomy, scaled up. The heart hangs in the middle, the front wall holds the valve door. */
export const small = matchMedia('(pointer: coarse)').matches;

export function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const HEART_Y = 5.1;
/** Where the rib cage stands, so that the heart has open floor in front of it. */
export const CAGE_Z = -6;
export const DOOR = { y: 2.1, z: 15.2, r: 2.15 };
/** Both people wait here, in front of the heart. */
export const PAIR_Z = 7.2;
export const START = { x: 0.9, z: 8.4 };

// Distance from the middle of the cage to its wall, every 15 degrees, starting behind the left ribs
const WALL = [29.8, 30.1, 29.4, 28.2, 26.9, 23.2, 21.4, 23.6, 27.5, 28.5, 29.9, 30.2, 29.7, 28.7, 28.3, 27.4, 22.9, 17.3, 15.1, 17.5, 24.5, 27.8, 28.2, 28.4];

/** How far the wall is from the middle of the cage in this direction. */
function wall(x: number, z: number): number {
  const turn = ((Math.atan2(CAGE_Z - z, x) + Math.PI) / (Math.PI * 2)) * 24, i = Math.floor(turn) % 24, k = turn - Math.floor(turn);
  return WALL[i]! * (1 - k) + WALL[(i + 1) % 24]! * k;
}
export const clear = (x: number, z: number, room: number) => Math.hypot(x, z - CAGE_Z) < wall(x, z) - room;

/** Keeps the person inside: walls, the spine, the two great vessels that reach the floor, and other people. */
export function keepOut(at: { x: number; z: number }, others: { x: number; z: number }[]): void {
  const push = (x: number, z: number, r: number) => {
    const dx = at.x - x, dz = at.z - z, d = Math.hypot(dx, dz) || 0.001;
    if (d < r) { at.x = x + (dx / d) * r; at.z = z + (dz / d) * r; }
  };
  push(-2.05, -0.2, 1.15); // inferior vena cava
  push(-0.35, -3.4, 1.05); // descending aorta
  for (const o of others) push(o.x, o.z, 0.55);
  if (Math.abs(at.x) < 8.6 && at.z < -9.6) at.z = -9.6;

  const r = Math.hypot(at.x, at.z - CAGE_Z), most = wall(at.x, at.z) - 4.2;
  if (r > most) { at.x *= most / r; at.z = CAGE_Z + (at.z - CAGE_Z) * (most / r); }
}
