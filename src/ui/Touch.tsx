import { useEffect, useRef, useState } from 'react';
import { T } from '../i18n';
import { player, stick } from '../world/player';
import { small } from '../world/place';

const REACH = 46;

/** A thumb stick on phones; pushing it to the edge runs. On a computer, one line with the keys until the first steps. */
export function Touch() {
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null), finger = useRef<number | null>(null);
  const [hint, setHint] = useState(!small);
  useEffect(() => {
    if (!hint) return;
    let steps = 0;
    const t = setInterval(() => { if (player.moved && ++steps > 5) setHint(false); }, 1000);
    return () => clearInterval(t);
  }, [hint]);
  useEffect(() => () => { stick.x = stick.y = 0; stick.run = stick.jump = false; }, []);

  const move = (e: React.PointerEvent) => {
    if (finger.current !== e.pointerId || !base.current) return;
    const b = base.current.getBoundingClientRect();
    let x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
    const d = Math.hypot(x, y), k = Math.min(1, REACH / (d || 1));
    x *= k; y *= k;
    stick.x = x / REACH; stick.y = -y / REACH; stick.run = d > REACH * 1.5;
    if (knob.current) knob.current.style.transform = `translate(${x}px, ${y}px)`;
  };
  const end = (e: React.PointerEvent) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null; stick.x = stick.y = 0; stick.run = false;
    if (knob.current) knob.current.style.transform = '';
  };
  if (!small) return hint ? <p className="keys">{T('Жүру: W A S D · Қарау: экранды басып, тінтуір · Секіру: Space · Жүгіру: Shift · Көзбен қарау: V · Ашу: E')}</p> : null;
  return (
    <div className="touch">
      <div ref={base} className="stick" role="group" aria-label={T('Жүру')}
        onPointerDown={(e) => { finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end}><div ref={knob} /></div>
      <button className="jump" aria-label={T('Секіру')} onPointerDown={() => { stick.jump = true; }}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M12 19V6M6.5 11.5L12 6l5.5 5.5" /></svg>
      </button>
    </div>
  );
}
