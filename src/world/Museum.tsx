import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferGeometry, CanvasTexture, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Day, dayName, daysOf, photo, useDays } from '../dates';
import type { Lang } from '../i18n';
import { useStore } from '../store';

type Spot = [x: number, y: number, z: number, turn: number, lying: boolean];
/** Hung like in an old photo museum: singles and pairs by turns, one of them lying. */
const HANG: [along: number, y: number, lying?: true][] = [[0.35, 1.52], [1.17, 2.03], [1.17, 1.06], [1.99, 1.55], [2.87, 2.0], [2.87, 1.1, true], [3.72, 1.52], [4.5, 2.03], [4.5, 1.06]];
const EVERY = 4.98;
const SPOTS: Spot[] = [];
for (const [x, turn] of [[-4.785, Math.PI / 2], [4.785, -Math.PI / 2]] as const) {
  for (let n = 0; n < 3; n++) for (const [u, y, lying] of HANG) { const z = 0.5 + n * EVERY + u; if (z < 12.9) SPOTS.push([x, y, z, turn, !!lying]); }
}
// The far wall, then the back of the middle wall
for (const [z, turn, from] of [[13.385, Math.PI, 4.55], [7.015, 0, -2.3]] as const) for (const [u, y, lying] of HANG) { const x = turn ? from - u : from + u; if (turn ? x > -4.5 : x < 2.1) SPOTS.push([x, y, z, turn, !!lying]); }
export const ON_WALLS = SPOTS.length;

const SHORT = 0.56, LONG = 0.74, BAR = 0.034, NOTE_W = 0.4, NOTE_H = 0.115;
/** Dark wooden bars with a thin inner edge of old gold. */
function bars(w: number, h: number, bar: number, deep: number): BufferGeometry {
  const box = (x: number, y: number, a: number, b: number) => new BoxGeometry(a, b, deep).translate(x, y, deep / 2) as BufferGeometry;
  return mergeGeometries([box(0, h / 2 + bar / 2, w + bar * 2, bar), box(0, -h / 2 - bar / 2, w + bar * 2, bar), box(w / 2 + bar / 2, 0, bar, h), box(-w / 2 - bar / 2, 0, bar, h)]);
}
const cut = (g: BufferGeometry, v0: number, v1: number) => { const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0)); return g; };
/** The picture and, under the frame, its note. Both are parts of one drawing. */
const NOTE = 150;
const shapes = [false, true].map((lying) => {
  const w = lying ? LONG : SHORT, h = lying ? SHORT : LONG, tall = Math.round((h / w) * 512), all = tall + NOTE;
  return {
    w, h, tall, all, wood: bars(w + 0.02, h + 0.02, BAR, 0.036), gold: bars(w, h, 0.01, 0.024),
    face: mergeGeometries([cut(new PlaneGeometry(w, h).translate(0, 0, 0.012), NOTE / all, 1), cut(new PlaneGeometry(NOTE_W, NOTE_H).translate(0, -h / 2 - BAR - 0.095, 0.006), 0, NOTE / all)]),
  };
});
const wood = new MeshStandardMaterial({ color: '#2c1f17', roughness: 0.36 }), gold = new MeshStandardMaterial({ color: '#6b4c26', roughness: 0.4, metalness: 0.7 });

function wrap(x: CanvasRenderingContext2D, text: string, wide: number, most: number): string[] {
  const lines: string[] = []; let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (x.measureText(next).width <= wide) line = next;
    else { if (line) lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length > most) { lines.length = most; lines[most - 1] = `${lines[most - 1]!.replace(/.{1,2}$/, '')}…`; }
  return lines;
}

function draw(x: CanvasRenderingContext2D, d: Day, tall: number, img?: ImageBitmap) {
  const w = 512, title = '"Literata Variable", Georgia, serif';
  x.fillStyle = '#f3ecdf'; x.fillRect(0, 0, w, tall); x.textAlign = 'center';
  if (img) {
    const same = img.width > img.height === w > tall, k = (same ? Math.max : Math.min)(w / img.width, tall / img.height), pw = img.width * k, ph = img.height * k;
    x.save(); x.beginPath(); x.rect(0, 0, w, tall); x.clip(); x.drawImage(img, (w - pw) / 2, (tall - ph) * (same ? 0.4 : 0.5), pw, ph); x.restore();
  } else {
    const [day, ...month] = dayName(d.happened_on).split(' '), y = tall / 2;
    x.fillStyle = '#8d2c3f'; x.font = `500 210px ${title}`; x.fillText(day!, w / 2, y + 40); x.font = `500 62px ${title}`; x.fillText(month.join(' '), w / 2, y + 125);
  }
  // The paper note: the date and what happened
  x.fillStyle = '#cfc6b1'; x.fillRect(0, tall, w, NOTE); x.strokeStyle = '#8f8670'; x.lineWidth = 3; x.strokeRect(7, tall + 7, w - 14, NOTE - 14);
  x.fillStyle = '#2b2622'; x.font = `600 36px ${title}`; x.fillText(dayName(d.happened_on), w / 2, tall + 52, w - 40);
  x.font = `500 31px ${title}`; wrap(x, d.title, w - 44, 2).forEach((l, i) => x.fillText(l, w / 2, tall + 90 + i * 35));
}

function Frame({ day, at, lang }: { day: Day; at: Spot; lang: Lang }) {
  const s = shapes[at[4] ? 1 : 0]!;
  const page = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = s.all;
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
    return { x: c.getContext('2d')!, t };
  }, [s]);
  useEffect(() => () => page.t.dispose(), [page]);
  useEffect(() => {
    let live = true;
    const show = (img?: ImageBitmap) => { if (live) { draw(page.x, day, s.tall, img); page.t.needsUpdate = true; } };
    document.fonts.ready.then(() => show());
    const file = day.data.preview ?? day.data.photo;
    if (file) photo(file).then(show, () => {}); // without the photo the date stays readable
    return () => { live = false; };
  }, [day, page, lang, s]);
  return (
    <group position={[at[0], at[1], at[2]]} rotation-y={at[3]} onClick={(e) => { if (e.delta < 6 && !document.pointerLockElement) { e.stopPropagation(); useStore.getState().set({ panel: 'year' }); } }}>
      <mesh material={wood} geometry={s.wood} /><mesh material={gold} geometry={s.gold} />
      <mesh geometry={s.face}><meshBasicMaterial map={page.t} color="#e4e0da" /></mesh>
    </group>
  );
}

/** The days of one year, hung on the walls. */
export function Museum({ year, lang }: { year: number; lang: Lang }) {
  const list = useDays((s) => s.list), days = useMemo(() => daysOf(list, year), [list, year]);
  return days.slice(0, SPOTS.length).map((d, i) => <Frame key={d.id} day={d} at={SPOTS[i]!} lang={lang} />);
}
