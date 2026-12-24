import { useEffect, useMemo } from 'react';
import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { type Day, dayName, daysOf, photo, useDays } from '../dates';
import type { Lang } from '../i18n';
import { useStore } from '../store';

/** Places on the walls, in the order people pass them. */
const SPOTS: [x: number, z: number, turn: number][] = [
  [3.1, -4.47, 0], [1.75, -4.47, 0], [-3.05, -4.47, 0], [-4.4, -4.47, 0],
  [-4.4, 4.47, Math.PI], [-3.05, 4.47, Math.PI], [-1.7, 4.47, Math.PI], [-0.35, 4.47, Math.PI], [1, 4.47, Math.PI], [2.2, 4.47, Math.PI],
];
const W = 1.02, H = 1.2;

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

function draw(x: CanvasRenderingContext2D, d: Day, img?: ImageBitmap) {
  const w = 612, h = 720, [day, ...month] = dayName(d.happened_on).split(' ');
  x.fillStyle = '#f7f2e8'; x.fillRect(0, 0, w, h); x.textAlign = 'center';
  const title = '"Literata Variable", Georgia, serif', plain = '"Golos Text Variable", sans-serif';
  if (img) {
    const bw = w - 92, bh = 410, k = Math.max(bw / img.width, bh / img.height), sw = bw / k, sh = bh / k;
    x.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.4, sw, sh, 46, 46, bw, bh);
    x.fillStyle = '#8d2c3f'; x.font = `500 58px ${title}`; x.fillText(dayName(d.happened_on), w / 2, 534);
    x.fillStyle = '#2b2622'; x.font = `500 38px ${plain}`;
    wrap(x, d.title, w - 90, 3).forEach((l, i) => x.fillText(l, w / 2, 590 + i * 45));
  } else {
    x.fillStyle = '#8d2c3f'; x.font = `500 250px ${title}`; x.fillText(day!, w / 2, 300);
    x.font = `500 62px ${title}`; x.fillText(month.join(' '), w / 2, 392);
    x.fillStyle = '#2b2622'; x.font = `500 44px ${plain}`;
    wrap(x, d.title, w - 110, 4).forEach((l, i) => x.fillText(l, w / 2, 490 + i * 50));
  }
}

function Frame({ day, at, lang }: { day: Day; at: (typeof SPOTS)[number]; lang: Lang }) {
  const page = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 612; c.height = 720;
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
    return { x: c.getContext('2d')!, t };
  }, []);
  useEffect(() => () => page.t.dispose(), [page]);
  useEffect(() => {
    let live = true;
    const show = (img?: ImageBitmap) => { if (live) { draw(page.x, day, img); page.t.needsUpdate = true; } };
    document.fonts.ready.then(() => show());
    if (day.data.photo) photo(day.data.preview ?? day.data.photo).then(show, () => {}); // without the photo the date stays readable
    return () => { live = false; };
  }, [day, page, lang]);
  const wood = useMemo(() => new MeshStandardMaterial({ color: '#2a211b', roughness: 0.42 }), []);
  return (
    <group position={[at[0], 1.58, at[1]]} rotation-y={at[2]} onClick={(e) => { if (e.delta < 6 && !document.pointerLockElement) { e.stopPropagation(); useStore.getState().set({ panel: 'year' }); } }}>
      <mesh material={wood} position={[0, H / 2 + 0.02, 0.02]}><boxGeometry args={[W + 0.08, 0.04, 0.045]} /></mesh>
      <mesh material={wood} position={[0, -H / 2 - 0.02, 0.02]}><boxGeometry args={[W + 0.08, 0.04, 0.045]} /></mesh>
      <mesh material={wood} position={[W / 2 + 0.02, 0, 0.02]}><boxGeometry args={[0.04, H, 0.045]} /></mesh>
      <mesh material={wood} position={[-W / 2 - 0.02, 0, 0.02]}><boxGeometry args={[0.04, H, 0.045]} /></mesh>
      <mesh position-z={0.012}><planeGeometry args={[W, H]} /><meshStandardMaterial map={page.t} roughness={0.8} emissive="#ffffff" emissiveMap={page.t} emissiveIntensity={0.16} /></mesh>
    </group>
  );
}

/** The days of one year, hung on the walls. */
export function Museum({ year, lang }: { year: number; lang: Lang }) {
  const list = useDays((s) => s.list), days = useMemo(() => daysOf(list, year), [list, year]);
  return days.slice(0, SPOTS.length).map((d, i) => <Frame key={d.id} day={d} at={SPOTS[i]!} lang={lang} />);
}
export const ON_WALLS = SPOTS.length;
