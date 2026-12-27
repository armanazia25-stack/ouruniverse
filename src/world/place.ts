/** The house: rooms along one corridor, and a lift that opens onto the museum of any year. Metres; x to the right, z towards the far end. */
export const small = matchMedia('(pointer: coarse)').matches;
export const FIRST_YEAR = 2007, LAST_YEAR = Math.max(2026, new Date().getFullYear());
/** Storey 0 is the corridor with the rooms, storey 1 is the first year. */
export const TOP = LAST_YEAR - FIRST_YEAR + 1;
export const yearOf = (storey: number) => FIRST_YEAR + storey - 1;

export type RoomId = 'home' | 'hall' | 'cinema' | 'cabinet' | 'museum' | 'dream' | 'lift';
export type Box = [x0: number, x1: number, z0: number, z1: number];
export const ROOMS: Record<RoomId, { box: Box; high: number; low?: number; solid: Box[] }> = {
  home: {
    box: [-12.45, -1.45, 0.5, 9.5], high: 3,
    solid: [[-9.6, -6.8, 6.05, 7.05], [-11.2, -10.15, 4.2, 6.5], [-6.6, -5.8, 4, 4.9], [-8.9, -7.5, 4.88, 5.62], [-5.75, -3.85, 0.5, 0.97], [-9.1, -7.2, 0.5, 1.25], [-11.7, -10, 0.5, 0.83], [-11.9, -11.4, 7.95, 8.45], [-12.05, -11.35, 1.6, 2.3]],
  },
  hall: { box: [-1.25, 1.25, 0, 19.6], high: 2.9, solid: [] },
  cinema: { box: [1.45, 18.2, 1, 14], high: 3.7, low: -2.61, solid: [[3.3, 13.5, 1.95, 6.75], [3.3, 13.5, 8.25, 13.05], [16.9, 18.2, 11.3, 14]] },
  cabinet: { box: [-6.65, -1.45, 9.9, 14.5], high: 2.9, solid: [[-6.1, -4.48, 11.2, 13.2], [-6.65, -6.2, 10.6, 10.96], [-6.65, -6.2, 13.44, 13.8], [-6.1, -2, 9.9, 10.25], [-2.4, -1.8, 13.7, 14.3], [-3.8, -3.15, 11.25, 11.95]] },
  museum: { box: [-4.8, 4.8, 0, 13.4], high: 3.5, solid: [[-2.4, 2.4, 6.76, 7], [-0.85, 0.85, 3.36, 3.84], [-0.85, 0.85, 9.96, 10.44]] },
  dream: { box: [1.45, 7.6, 14.4, 19.4], high: 3, solid: [[6.75, 7.6, 16.02, 17.78], [5.95, 6.75, 16.5, 17.3], [3.85, 4.45, 15.9, 16.5], [4.2, 4.8, 17.3, 17.9], [6.85, 7.4, 14.6, 15.2], [1.65, 2.15, 18.65, 19.15]] },
  lift: { box: [-1.05, 1.05, -2.44, -0.34], high: 2.5, solid: [] },
};

/** Passages through the walls. `open` runs from 0 to 1 and is moved by the house. */
export const DOORS = {
  home: { box: [-1.45, -1.25, 3.5, 4.5] as Box, high: 2.2, open: 0 },
  cabinet: { box: [-1.45, -1.25, 11.7, 12.7] as Box, high: 2.2, open: 0 },
  cinema: { box: [1.25, 1.45, 7, 8] as Box, high: 2.2, open: 0 },
  dream: { box: [1.25, 1.45, 16.3, 17.3] as Box, high: 2.2, open: 0 },
  museum: { box: [-0.6, 0.6, 19.6, 19.94] as Box, high: 2.25, open: 0 },
  lift: { box: [-0.6, 0.6, -0.34, 0] as Box, high: 2.25, open: 0 },
};
/** Rooms that are loaded and drawn once; doors open only onto these. */
export const READY = new Set<RoomId>();
export type DoorId = keyof typeof DOORS;

const BODY = 0.26;
export const START = { x: -5.05, z: 6.7, yaw: 0.62 };
/** The museum is one room in two places: behind the far end of the corridor, or right in front of the lift. */
export const AWAY = 19.94;
export const museumAt = (upstairs: boolean) => (upstairs ? 0 : AWAY);
/** True when a device cannot keep up even with fewer pixels: moving shadows and dust are left out then. */
export const strain = { tired: false };
export const WAITING = { x: -10.45, z: 2.75 };
export const SCREEN = { x: 18.58, y: 0.825, z: 7.5, wide: 11.2, high: 4.75 };

/** Where a person appears after choosing a room from the list. The cabinet is entered through its own door. */
export const ENTRY: Record<Exclude<RoomId, 'hall'>, { x: number; z: number; yaw: number }> = {
  home: START, cinema: { x: 2.4, z: 7.5, yaw: -Math.PI / 2 }, museum: { x: 0, z: AWAY + 1.3, yaw: Math.PI }, dream: { x: 2.2, z: 16.8, yaw: -Math.PI / 2 },
  cabinet: { x: 0.3, z: 12.2, yaw: Math.PI / 2 }, lift: { x: 0, z: 1.5, yaw: 0 },
};

/** Every armchair of the cinema: eight on each side of the aisle, nine rows. */
export const SEATS: { x: number; y: number; z: number }[] = [];
for (let row = 0; row < 9; row++) for (const side of [-1, 1]) for (let k = 0; k < 8; k++) {
  const z = 7.5 + side * (1.11 + k * 0.625);
  if (z > 1.95 && z < 13.05) SEATS.push({ x: 3.72 + row * 1.12, y: -0.29 * (row + 1), z });
}

/** Which rooms can be walked right now: the lift opens either onto the corridor or onto one year. */
const here = (upstairs: boolean): RoomId[] => (upstairs ? ['museum', 'lift'] : ['hall', 'home', 'cinema', 'cabinet', 'dream', 'museum', 'lift']);
const own = (id: RoomId, z: number, upstairs: boolean) => (id === 'museum' ? z - museumAt(upstairs) : z);
const inside = ([x0, x1, z0, z1]: Box, x: number, z: number, less = 0) => x > x0 + less && x < x1 - less && z > z0 + less && z < z1 - less;

export function roomAt(x: number, z: number, upstairs: boolean): RoomId | null {
  for (const id of here(upstairs)) if (inside(ROOMS[id].box, x, own(id, z, upstairs))) return id;
  return null;
}

/** The cinema goes down in nine steps towards the screen. */
const step = (x: number) => (x < 3.3 ? 0 : -0.29 * Math.min(9, Math.floor((x - 3.3) / 1.12) + 1));

function through(id: DoorId, x: number, z: number, less: number, longer: number): boolean {
  const [x0, x1, z0, z1] = DOORS[id].box, side = id !== 'lift' && id !== 'museum';
  return side ? x > x0 - longer && x < x1 + longer && z > z0 + less && z < z1 - less : z > z0 - longer && z < z1 + longer && x > x0 + less && x < x1 - less;
}

/** How high the floor is under this point, or null where there is no way. */
export function floorAt(x: number, z: number, upstairs: boolean): number | null {
  for (const id of here(upstairs)) {
    const r = ROOMS[id], w = own(id, z, upstairs);
    if (!inside(r.box, x, w, BODY)) continue;
    for (const s of r.solid) if (inside(s, x, w, -BODY)) return null;
    return id === 'cinema' ? step(x) : 0;
  }
  for (const id of Object.keys(DOORS) as DoorId[]) {
    if (upstairs && id !== 'lift') continue;
    if (DOORS[id].open > 0.55 && through(id, x, z, 0.2, BODY)) return 0;
  }
  return null;
}
