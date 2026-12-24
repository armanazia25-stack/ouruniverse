import { Vector3 } from 'three';
import { useStore } from '../store';
import { keepOut, START } from './place';

/** The person at this screen. Read and written every frame, so it lives outside React. */
export const player = {
  at: new Vector3(START.x, 0, START.z),
  speed: new Vector3(),
  facing: Math.PI, yaw: 0, pitch: -0.06,
  /** Camera distance; 0 means looking through the person's own eyes. */
  far: 3.6,
  ground: true, moved: false,
};

/** What the person asks for right now: x right, y forward, both -1..1 */
export const stick = { x: 0, y: 0, jump: false, run: false };

const held = new Set<string>();
const WALK = 2.6, RUN = 5.4, JUMP = 4.7, GRAVITY = 14;

export const look = (dx: number, dy: number) => {
  player.yaw -= dx;
  player.pitch = Math.min(1.35, Math.max(-1.2, player.pitch + dy));
};
export const zoom = (by: number) => {
  const next = Math.min(7, Math.max(0, player.far + by));
  player.far = next < 1.1 ? (by < 0 ? 0 : 1.4) : next;
};

const busy = () => {
  const s = useStore.getState();
  return s.phase !== 'world' || !!s.panel;
};

export function listen(el: HTMLElement): () => void {
  const stop = new AbortController(), on = { signal: stop.signal };
  addEventListener('keydown', (e) => {
    if (busy() || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input,textarea,select,dialog')) return;
    if (e.code === 'KeyV' && !e.repeat) player.far = player.far ? 0 : 3.6;
    if (e.code === 'Space') { if (!(e.target as HTMLElement).closest?.('button')) e.preventDefault(); else return; }
    held.add(e.code);
  }, on);
  addEventListener('keyup', (e) => held.delete(e.code), on);
  addEventListener('blur', () => held.clear(), on);

  // Mouse: click once and look around freely, like in Minecraft; Esc gives the pointer back
  el.addEventListener('click', () => {
    if (!busy() && matchMedia('(pointer: fine)').matches && document.pointerLockElement !== el) {
      Promise.resolve(el.requestPointerLock?.()).catch(() => {}); // dragging still works
    }
  }, on);
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === el && !busy()) look(e.movementX * 0.0022, e.movementY * 0.002); }, on);
  el.addEventListener('wheel', (e) => { if (!busy()) zoom(Math.sign(e.deltaY) * 0.5); }, { ...on, passive: true });

  // Finger, or a dragged mouse
  const fingers = new Map<number, { x: number; y: number }>();
  let gap = 0;
  el.addEventListener('pointerdown', (e) => {
    if (busy() || document.pointerLockElement === el) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); gap = 0;
  }, on);
  el.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (fingers.size === 1) look((e.clientX - f.x) * 0.005, (e.clientY - f.y) * 0.004);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()] as [typeof f, typeof f], now = Math.hypot(a.x - b.x, a.y - b.y);
      if (gap) zoom((gap - now) * 0.012);
      gap = now;
    }
  }, on);
  for (const end of ['pointerup', 'pointercancel'] as const) el.addEventListener(end, (e) => { fingers.delete(e.pointerId); gap = 0; }, on);
  return () => { stop.abort(); held.clear(); };
}

const key = (...codes: string[]) => (codes.some((c) => held.has(c)) ? 1 : 0);

export function walk(dt: number, others: { x: number; z: number }[]): void {
  if (busy()) { held.clear(); stick.x = stick.y = 0; stick.jump = false; }
  let x = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') + stick.x, y = key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown') + stick.y;
  const push = Math.hypot(x, y);
  if (push > 1) { x /= push; y /= push; }
  const top = key('ShiftLeft', 'ShiftRight') || stick.run ? RUN : WALK;
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), { at, speed } = player;
  const ease = 1 - Math.exp(-(player.ground ? 11 : 3) * dt);
  speed.x += ((x * cos - y * sin) * top - speed.x) * ease;
  speed.z += ((-x * sin - y * cos) * top - speed.z) * ease;
  at.x += speed.x * dt; at.z += speed.z * dt;
  const was = { x: at.x, z: at.z };
  keepOut(at, others);
  if (at.x !== was.x || at.z !== was.z) { speed.x *= 0.9; speed.z *= 0.9; }

  const floor = 0;
  if (player.ground && (key('Space') || stick.jump)) { speed.y = JUMP; player.ground = false; }
  stick.jump = false;
  if (player.ground) at.y += (floor - at.y) * (1 - Math.exp(-18 * dt));
  else {
    speed.y -= GRAVITY * dt; at.y += speed.y * dt;
    if (at.y <= floor) { at.y = floor; speed.y = 0; player.ground = true; }
  }
  if (push > 0.05) {
    player.moved = true;
    const want = Math.atan2(speed.x, speed.z), turn = Math.atan2(Math.sin(want - player.facing), Math.cos(want - player.facing));
    player.facing += turn * (1 - Math.exp(-10 * dt));
  }
}
