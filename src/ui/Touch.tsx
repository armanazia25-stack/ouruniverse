import { useEffect, useRef, useState } from 'react';
import { T } from '../i18n';
import { player, stick, taps } from '../world/player';
import { small } from '../world/place';

const REACH = 48, STILL = 0.14;

/** On phones the whole lower left is the stick: it comes to where the thumb lands. On a computer, one line with the keys until the first steps. */
export function Touch() {
  const pad = useRef<HTMLDivElement>(null), base = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null);
  const finger = useRef<{ id: number; x: number; y: number; at: number; far: number } | null>(null);
  const [hint, setHint] = useState(!small);
  useEffect(() => {
    if (!hint) return;
    let steps = 0;
    const t = setInterval(() => { if (player.moved && ++steps > 5) setHint(false); }, 1000);
    return () => clearInterval(t);
  }, [hint]);
  useEffect(() => () => { stick.x = stick.y = 0; stick.run = stick.jump = false; }, []);

  const down = (e: React.PointerEvent) => {
    if (finger.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, far: 0 };
    const b = pad.current!.getBoundingClientRect(), s = base.current!, r = s.offsetWidth / 2;
    s.style.left = `${e.clientX - b.left - r}px`; s.style.top = `${e.clientY - b.top - r}px`; s.style.bottom = 'auto'; s.classList.add('on');
  };
  const move = (e: React.PointerEvent) => {
    const f = finger.current; if (f?.id !== e.pointerId) return;
    let x = e.clientX - f.x, y = e.clientY - f.y;
    const d = Math.hypot(x, y), k = Math.min(1, REACH / (d || 1)), n = Math.min(1, d / REACH), go = n < STILL ? 0 : (n - STILL) / (1 - STILL);
    f.far = Math.max(f.far, d); x *= k; y *= k;
    stick.x = d ? (x / (n * REACH)) * go : 0; stick.y = d ? (-y / (n * REACH)) * go : 0; stick.run = d > REACH * 1.6;
    if (knob.current) knob.current.style.transform = `translate(${x}px, ${y}px)`;
  };
  const end = (e: React.PointerEvent) => {
    const f = finger.current; if (f?.id !== e.pointerId) return;
    if (e.type === 'pointerup' && f.far < 8 && e.timeStamp - f.at < 300) taps.push({ x: e.clientX, y: e.clientY });
    finger.current = null; stick.x = stick.y = 0; stick.run = false;
    if (knob.current) knob.current.style.transform = '';
    if (base.current) { base.current.removeAttribute('style'); base.current.classList.remove('on'); }
  };
  if (!small) return hint ? <p className="keys">{T('Жүру: W A S D · Қарау: экранды басып, тінтуір · Жүгіру: Shift · Ашу, отыру: E · Бөлмелер: R')}</p> : null;
  return (
    <>
      <div ref={pad} className="pad" role="group" aria-label={T('Жүру')} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
        <div ref={base} className="stick"><div ref={knob} /></div>
      </div>
      <button className="jump" aria-label={T('Секіру')} onPointerDown={() => { stick.jump = true; }}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M12 19V6M6.5 11.5L12 6l5.5 5.5" /></svg>
      </button>
    </>
  );
}
