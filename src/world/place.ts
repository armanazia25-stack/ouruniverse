/** The house: a living room, and above it one storey for every year, joined by stairs. Metres; z grows towards the front wall. */
export const small = matchMedia('(pointer: coarse)').matches;
export const STOREY = 3.2, CEILING = 3;
export const FIRST_YEAR = 2007, LAST_YEAR = Math.max(2026, new Date().getFullYear());
/** Storey 0 is home, storey 1 is the first year. */
export const TOP = LAST_YEAR - FIRST_YEAR + 1;
export const yearOf = (storey: number) => FIRST_YEAR + storey - 1;

const X = 5.5, Z = 4.5, BODY = 0.28;
/** The stairs run along the right wall, from the front of the room to the back. */
const STAIR = { x: 3.9, low: 2.24, high: -2.8 };
export const START = { x: 1.9, z: 1.7, yaw: 0.62 };
export const WAITING = { x: 0.75, z: -3 };

type Box = [x0: number, x1: number, z0: number, z1: number];
const HOME: Box[] = [
  [-2.65, 0.15, 1.05, 2.05], [-4.25, -3.2, -0.8, 1.5], [0.35, 1.15, -1, -0.1], [-1.95, -0.55, -0.12, 0.62],
  [1.2, 3.1, -4.5, -4.03], [-2.15, -0.25, -4.5, -3.75], [-4.75, -3.05, -4.5, -4.17], [-4.95, -4.45, 2.95, 3.45], [-5.1, -4.4, -3.4, -2.7],
];
const YEAR: Box[] = [[-1.65, -0.75, -0.45, 0.45], [-0.1, 0.8, -0.55, 0.35], [-5.2, -4.4, -0.4, 0.4], [2.75, 3.25, 3.6, 4.2]];

/** How high the floor is under this point for someone standing at height y, or null where there is no way. */
export function floorAt(x: number, z: number, y: number): number | null {
  if (Math.abs(x) > X - BODY || Math.abs(z) > Z - BODY) return null;
  if (z < STAIR.low && z > STAIR.high && x > STAIR.x - BODY) {
    if (x < STAIR.x + BODY + 0.05) return null; // the railing
    const up = (STAIR.low - z) / (STAIR.low - STAIR.high), k = Math.min(TOP - 1, Math.floor((y + 0.5) / STOREY - up)), h = (k + up) * STOREY;
    return k < 0 || h < y - 1.4 ? null : h;
  }
  const k = Math.min(TOP, Math.floor((y + 0.5) / STOREY));
  if (k < 0) return null;
  for (const [x0, x1, z0, z1] of k ? YEAR : HOME) if (x > x0 - BODY && x < x1 + BODY && z > z0 - BODY && z < z1 + BODY) return null;
  return k * STOREY;
}

/** Whether the camera may be here: inside the walls, and not inside a floor. */
export function openAt(x: number, y: number, z: number): boolean {
  if (Math.abs(x) > X - 0.22 || Math.abs(z) > Z - 0.22 || y < 0.15 || y > TOP * STOREY + CEILING - 0.12) return false;
  if (x > STAIR.x + 0.12 && z < STAIR.low && z > STAIR.high) {
    const up = (STAIR.low - z) / (STAIR.low - STAIR.high), over = (y / STOREY - up) - Math.floor(y / STOREY - up);
    return over * STOREY > 0.15 && over * STOREY < STOREY - 0.4;
  }
  const over = y - Math.floor(y / STOREY) * STOREY;
  return over > 0.15 && over < CEILING - 0.1;
}
