import { Vector3 } from 'three';
import { useMusic } from '../music';
import { isEditing, useStore } from '../store';
import { ENTRY, floorAt, READY, type RoomId, SEATS, START } from './place';

/** The person at this screen. Read and written every frame, so it lives outside React. */
export const player = {
  at: new Vector3(START.x, 0, START.z),
  speed: new Vector3(),
  yaw: START.yaw, pitch: 0,
  ground: true, moved: false,
  /** A place on the floor that was touched: the person walks there alone. */
  goal: null as { x: number; z: number; near: number; stuck: number } | null,
  /** The armchair that would be taken now. */
  aim: null as number | null,
};
/** Where the finger or the mouse has turned to; the head follows softly. */
const turn = { yaw: START.yaw, pitch: 0 };

/** What the person asks for right now: x right, y forward, both -1..1 */
export const stick = { x: 0, y: 0, jump: false, run: false };
/** Short touches on the picture, answered on the next frame. */
export const taps: { x: number; y: number }[] = [];

const held = new Set<string>();
const WALK = 2.5, RUN = 4.6, JUMP = 4.1, GRAVITY = 14;
export const EYES = 1.62, SEATED = 1.2;

export const look = (dx: number, dy: number) => {
  turn.yaw -= dx;
  turn.pitch = Math.min(1.3, Math.max(-1.3, turn.pitch + dy));
};
export const face = (yaw: number, pitch = 0) => { turn.yaw = player.yaw = yaw; turn.pitch = player.pitch = pitch; };

/** Into an armchair, looking at the middle of the screen. */
export function sit(i: number): void {
  const s = SEATS[i]; if (!s) return;
  player.at.set(s.x + 0.04, s.y, s.z); player.speed.set(0, 0, 0); player.ground = true; player.goal = null;
  const want = -Math.PI / 2 + Math.atan2(s.z - 7.5, 18.58 - s.x), now = turn.yaw;
  turn.yaw = now + Math.atan2(Math.sin(want - now), Math.cos(want - now));
  turn.pitch = Math.atan2(s.y + SEATED - 0.825, 18.58 - s.x);
  useStore.setState({ seat: i });
}
/** Up again, into the aisle beside the same row. */
export function stand(): void {
  const { seat } = useStore.getState(); if (seat === null) return;
  const s = SEATS[seat]!, z = 7.5 + Math.sign(s.z - 7.5) * 0.35;
  player.at.set(s.x, floorAt(s.x, z, false) ?? s.y, z); player.speed.set(0, 0, 0);
  useStore.setState({ seat: null, wide: false });
}

/** Straight into a room; one that is still being got ready opens as soon as it can. */
export async function go(id: Exclude<RoomId, 'hall'>): Promise<void> {
  const { set } = useStore.getState();
  held.clear(); document.exitPointerLock?.();
  set({ panel: null, going: id, seat: null, wide: false });
  await new Promise((ok) => setTimeout(ok, 260)); // the picture fades first
  for (let i = 0; !(READY.has(id) && READY.has('hall')) && i < 300; i++) { await new Promise((ok) => setTimeout(ok, 100)); if (useStore.getState().going !== id) return; }
  const s = useStore.getState(); if (s.phase !== 'world') return;
  const e = ENTRY[id], open = id === 'cabinet' && isEditing(s.me);
  player.at.set(open ? -2.3 : e.x, 0, e.z); player.speed.set(0, 0, 0); player.ground = true; player.goal = null; face(e.yaw);
  set({ storey: 0, riding: null, room: open || id !== 'cabinet' ? id : 'hall' });
  await new Promise((ok) => setTimeout(ok, 120));
  if (useStore.getState().going === id) set({ going: null });
}

/** Does what the place offers: the button on the screen and the E key are the same. */
export function act(): void {
  const { spot, me, seat } = useStore.getState();
  if (seat !== null) return stand();
  if (!spot) return;
  if (spot === 'speaker') { useMusic.setState({ on: !useMusic.getState().on }); return; }
  if (spot === 'seat') { if (player.aim !== null) sit(player.aim); return; }
  open(spot === 'desk' ? (isEditing(me) ? 'control' : 'edit') : spot === 'lock' ? 'edit' : spot);
}
export function open(panel: 'edit' | 'control' | 'year' | 'lift' | 'films' | 'dreams' | 'rooms'): void {
  held.clear(); document.exitPointerLock?.();
  useStore.setState({ panel });
}

const busy = () => {
  const s = useStore.getState();
  return s.phase !== 'world' || !!s.panel || s.wide || !!s.going;
};

export function listen(el: HTMLElement): () => void {
  const stop = new AbortController(), on = { signal: stop.signal };
  addEventListener('keydown', (e) => {
    if (busy() || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input,textarea,select,dialog')) return;
    if (e.code === 'Space') { if (!(e.target as HTMLElement).closest?.('button')) e.preventDefault(); else return; }
    if (e.repeat) return;
    if (e.code === 'KeyE') { act(); return; }
    if (e.code === 'KeyF' && useStore.getState().room === 'cinema') { open('films'); return; }
    if (e.code === 'KeyR') { open('rooms'); return; }
    held.add(e.code);
  }, on);
  addEventListener('keyup', (e) => held.delete(e.code), on);
  addEventListener('blur', () => held.clear(), on);

  // Mouse: click once and look around freely, like in Minecraft; Esc gives the pointer back
  const mouse = matchMedia('(pointer: fine)');
  el.addEventListener('click', () => {
    if (!busy() && mouse.matches && document.pointerLockElement !== el) {
      Promise.resolve(el.requestPointerLock?.()).catch(() => {}); // dragging still works
    }
  }, on);
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === el && !busy()) look(e.movementX * 0.0022, e.movementY * 0.002); }, on);

  // Every finger on the picture turns the head; a short touch is a wish to go there or to sit down
  const fingers = new Map<number, { x: number; y: number; far: number; at: number }>();
  el.addEventListener('pointerdown', (e) => {
    if (busy() || document.pointerLockElement === el) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, far: 0, at: e.timeStamp }); el.setPointerCapture(e.pointerId);
  }, on);
  el.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.far += Math.hypot(dx, dy); f.x = e.clientX; f.y = e.clientY;
    if (f.far > 6) look(dx * 0.0052, dy * 0.0042);
  }, on);
  el.addEventListener('pointerup', (e) => {
    const f = fingers.get(e.pointerId); fingers.delete(e.pointerId);
    if (f && e.pointerType !== 'mouse' && f.far < 10 && e.timeStamp - f.at < 350) taps.push({ x: e.clientX, y: e.clientY });
  }, on);
  el.addEventListener('pointercancel', (e) => { fingers.delete(e.pointerId); }, on);
  return () => { stop.abort(); held.clear(); taps.length = 0; };
}

const key = (...codes: string[]) => (codes.some((c) => held.has(c)) ? 1 : 0);

export function walk(dt: number, others: { x: number; z: number }[]): void {
  const { at, speed } = player, soft = 1 - Math.exp(-28 * dt);
  player.yaw += (turn.yaw - player.yaw) * soft; player.pitch += (turn.pitch - player.pitch) * soft;
  if (busy()) { held.clear(); stick.x = stick.y = 0; stick.jump = false; player.goal = null; }
  let x = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') + stick.x, y = key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown') + stick.y;
  let push = Math.hypot(x, y);
  if (push > 1) { x /= push; y /= push; }
  const s = useStore.getState();
  if (s.seat !== null) { // walking away from an armchair is getting up
    if (push > 0.6 || key('Space') || stick.jump) stand();
    stick.jump = false; if (useStore.getState().seat !== null) return;
  }
  const top = key('ShiftLeft', 'ShiftRight') || stick.run ? RUN : WALK, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  let wx = (x * cos - y * sin) * top, wz = (-x * sin - y * cos) * top;
  if (push > 0.08) player.goal = null;
  const g = player.goal, wasX = at.x, wasZ = at.z;
  if (g) {
    const gx = g.x - at.x, gz = g.z - at.z, d = Math.hypot(gx, gz);
    if (d < g.near) player.goal = null;
    else { const v = Math.min(WALK * 1.25, 0.5 + d * 2.5); wx = (gx / d) * v; wz = (gz / d) * v; push = 1; }
  }
  const ease = 1 - Math.exp(-(player.ground ? 12 : 3) * dt);
  speed.x += (wx - speed.x) * ease; speed.z += (wz - speed.z) * ease;
  // One direction at a time, so walls and furniture are slid along instead of being stuck to
  const up = s.storey > 0;
  const free = (x: number, z: number) => floorAt(x, z, up) !== null
    && !(up ? [] : others).some((o) => Math.hypot(x - o.x, z - o.z) < Math.min(0.5, Math.hypot(at.x - o.x, at.z - o.z)));
  const nx = at.x + speed.x * dt, nz = at.z + speed.z * dt;
  if (free(nx, at.z)) at.x = nx; else speed.x = 0;
  if (free(at.x, nz)) at.z = nz; else speed.z = 0;
  if (g && player.goal) { g.stuck = Math.hypot(at.x - wasX, at.z - wasZ) < 0.35 * dt ? g.stuck + dt : 0; if (g.stuck > 0.4) player.goal = null; }

  const floor = floorAt(at.x, at.z, up) ?? at.y;
  if (player.ground && (key('Space') || stick.jump)) { speed.y = JUMP; player.ground = false; }
  stick.jump = false;
  if (player.ground) at.y += (floor - at.y) * (1 - Math.exp(-14 * dt));
  else {
    speed.y -= GRAVITY * dt; at.y += speed.y * dt;
    if (at.y <= floor) { at.y = floor; speed.y = 0; player.ground = true; }
  }
  if (push > 0.08) player.moved = true;
}

/** Back to the living room, for the next visit. */
export function home(): void {
  player.at.set(START.x, 0, START.z); player.speed.set(0, 0, 0); player.ground = true; player.goal = null;
  face(START.yaw);
}
