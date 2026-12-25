import { useEffect, useMemo } from 'react';
import { AdditiveBlending, CanvasTexture, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { dreams, type Page, thoughts, useDreams } from '../dreams';
import { type Lang, T } from '../i18n';
import { open } from './player';
import { Piece, Sign } from './House';
import { wrap } from './Museum';

const W = 0.6, H = 0.45, ROWS = [2.03, 1.52, 1.01], sheet = new PlaneGeometry(W, H);
/** Places for pages on one board, filled from the middle outwards. */
const PLACES = ROWS.flatMap((y, r) => Array.from({ length: 7 }, (_, c) => ({ x: 2.54 + c * 0.67, y, tilt: Math.sin(c * 5.1 + r * 2.3) * 0.03, far: Math.abs(c - 3) + Math.abs(r - 1) * 1.6 }))).sort((a, b) => a.far - b.far);
const TITLE = '"Literata Variable", Georgia, serif', TEXT = '"Golos Text Variable", sans-serif';
const PAPER = { alia: '#f6dfdc', zangar: '#dce6f2' }, INK = { alia: '#8d2c3f', zangar: '#27517f' };
export const STATUS = { dream: 'Армандаймыз', doing: 'Орындап жатырмыз', done: 'Орындалды' } as const;

function Paper({ page, at, turn, lang }: { page: Page | null; at: [number, number, number]; turn: number; lang: Lang }) {
  const look = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 384;
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
    return { x: c.getContext('2d')!, t, m: new MeshBasicMaterial({ map: t, color: '#e9e2d6' }) };
  }, []);
  useEffect(() => () => { look.t.dispose(); look.m.dispose(); }, [look]);
  useEffect(() => {
    let live = true;
    document.fonts.ready.then(() => {
      if (!live) return;
      const { x, t } = look, by = page?.author ?? 'alia';
      x.fillStyle = page ? PAPER[by] : '#f3ead9'; x.fillRect(0, 0, 512, 384);
      x.fillStyle = 'rgba(60,40,30,.10)'; for (let y = 92; y < 384; y += 48) x.fillRect(28, y, 456, 2);
      x.fillStyle = INK[by]; x.beginPath(); x.arc(256, 20, 9, 0, 7); x.fill();
      x.fillStyle = '#2b2429'; x.textAlign = 'left'; x.font = `600 42px ${TITLE}`;
      const head = wrap(x, page?.title ?? T('Осында жаз'), 450, page?.body ? 2 : 4); head.forEach((l, i) => x.fillText(l, 30, 80 + i * 48));
      if (page?.body) { x.font = `400 30px ${TEXT}`; x.fillStyle = '#51464c'; wrap(x, page.body, 450, 4 - head.length + 1).forEach((l, i) => x.fillText(l, 30, 84 + (head.length + i) * 48)); }
      if (page?.status) { x.font = `600 25px ${TEXT}`; x.fillStyle = page.status === 'done' ? '#2f6b46' : INK[by]; x.fillText((page.status === 'done' ? '✓ ' : '') + T(STATUS[page.status]), 30, 356); }
      t.needsUpdate = true;
    });
    return () => { live = false; };
  }, [page, look, lang]);
  return <mesh geometry={sheet} material={look.m} position={at} rotation={[0, turn, 0]} onClick={(e) => { if (e.delta < 8 && !document.pointerLockElement) { e.stopPropagation(); open('dreams'); } }} />;
}

/** The moon over the desk, with its seas and a soft light round it. */
function Moon() {
  const [face, halo] = useMemo(() => {
    const draw = (n: number, f: (x: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d')!); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
    const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
    return [draw(512, (x) => {
      const g = x.createRadialGradient(210, 200, 20, 256, 256, 256); g.addColorStop(0, '#fffaf0'); g.addColorStop(0.75, '#f3e3c3'); g.addColorStop(1, '#d9c096');
      x.beginPath(); x.arc(256, 256, 255, 0, 7); x.clip(); x.fillStyle = g; x.fillRect(0, 0, 512, 512); x.filter = 'blur(14px)';
      for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(150,128,98,${0.12 + rnd(i) * 0.16})`; x.beginPath(); x.ellipse(110 + rnd(i + 20) * 290, 90 + rnd(i + 40) * 300, 24 + rnd(i + 60) * 60, 18 + rnd(i + 80) * 44, rnd(i) * 3, 0, 7); x.fill(); }
      x.filter = 'blur(1.5px)';
      for (let i = 0; i < 46; i++) { const r = 3 + rnd(i + 5) ** 3 * 22, a = rnd(i + 100) * 7, d = Math.sqrt(rnd(i + 200)) * 225, px = 256 + Math.cos(a) * d, py = 256 + Math.sin(a) * d; x.fillStyle = 'rgba(140,116,86,.22)'; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,250,236,.5)'; x.lineWidth = 1.6; x.beginPath(); x.arc(px, py, r, 2.4, 5.2); x.stroke(); }
    }), draw(256, (x) => { const g = x.createRadialGradient(128, 128, 52, 128, 128, 127); g.addColorStop(0, 'rgba(255,222,165,.55)'); g.addColorStop(0.35, 'rgba(255,210,150,.17)'); g.addColorStop(1, 'rgba(255,200,140,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); })] as const;
  }, []);
  return (
    <group position={[7.54, 1.95, 16.9]} rotation-y={-Math.PI / 2}>
      <mesh position-z={0.012}><circleGeometry args={[0.52, 64]} /><meshBasicMaterial map={face} toneMapped={false} /></mesh>
      <mesh position-z={-0.03}><planeGeometry args={[2.3, 2.3]} /><meshBasicMaterial map={halo} transparent depthWrite={false} toneMapped={false} blending={AdditiveBlending} /></mesh>
    </group>
  );
}

/** Two boards full of pages: dreams on one side, thoughts on the other. */
export function Dreams({ lang }: { lang: Lang }) {
  const list = useDreams((s) => s.list);
  const board = (pages: Page[], z: number, turn: number) => (pages.length ? pages.slice(0, PLACES.length) : [null]).map((p, i) => {
    const s = PLACES[i]!; return <group key={p?.id ?? 'none'} position={[s.x, s.y, z]} rotation-z={s.tilt}><Paper page={p} at={[0, 0, 0]} turn={turn} lang={lang} /></group>;
  });
  return (
    <>
      {board(dreams(list), 14.428, 0)}{board(thoughts(list), 19.372, Math.PI)}
      <Moon />
      <Sign text={T('Армандар')} at={[4.55, 2.7, 14.41]} turn={0} /><Sign text={T('Ойлар')} at={[4.55, 2.7, 19.39]} turn={Math.PI} />
      <Piece name="chair" at={[6.35, 0, 16.9]} turn={-Math.PI / 2} /><Piece name="plant" at={[7.15, 0, 14.9]} turn={0.3} size={1.2} />
      <Piece name="pouf" at={[4.15, 0, 16.2]} /><Piece name="pouf" at={[4.5, 0, 17.6]} turn={0.6} /><Piece name="lamp" at={[1.9, 0, 18.9]} turn={0.3} />
    </>
  );
}
