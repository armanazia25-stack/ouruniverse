import { useEffect, useRef, useState } from 'react';
import { Trouble } from './parts';
import { T } from '../i18n';
import { explain } from '../text';
import { ApiError } from '../api';

const SIDE = 512;

/** The face is a square: drag the photo and zoom until the face fills it. */
export function Crop({ file, busy, onDone, onCancel }: { file: File; busy: boolean; onDone: (b: Blob) => void; onCancel: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [zoom, setZoom] = useState(1), [at, setAt] = useState({ x: 0.5, y: 0.4 });
  const [error, setError] = useState('');
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let live = true, made: ImageBitmap | null = null;
    createImageBitmap(file).then((b) => { if (live) setImg(made = b); else b.close(); },
      () => setError(explain(new ApiError('photo_unreadable'))));
    return () => { live = false; made?.close(); };
  }, [file]);

  const side = img ? Math.min(img.width, img.height) / zoom : 1;
  const clamp = (v: number, full: number) => Math.min(1 - side / 2 / full, Math.max(side / 2 / full, v));
  const x = img ? clamp(at.x, img.width) : 0, y = img ? clamp(at.y, img.height) : 0;

  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (c && img) c.drawImage(img, x * img.width - side / 2, y * img.height - side / 2, side, side, 0, 0, SIDE, SIDE);
  }, [img, x, y, side]);

  if (error) return <div className="crop"><Trouble text={error} /><button type="button" className="chip" onClick={onCancel}>{T('Жабу')}</button></div>;
  return (
    <div className="crop">
      <canvas ref={canvas} width={SIDE} height={SIDE} aria-label={T('Бетке қойылатын бөлік')}
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!drag.current || !img) return;
          const k = side / e.currentTarget.clientWidth;
          setAt({ x: x - (e.clientX - drag.current.x) * k / img.width, y: y - (e.clientY - drag.current.y) * k / img.height });
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
      <label className="field"><span>{T('Жақындату. Фотоны саусақпен жылжытуға болады.')}</span>
        <input type="range" min={1} max={6} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
      </label>
      <div className="line">
        <button type="button" className="chip" onClick={onCancel}>{T('Болдырмау')}</button>
        <button type="button" className="chip on" disabled={busy || !img}
          onClick={() => canvas.current?.toBlob((b) => b && onDone(b), 'image/jpeg', 0.92)}>{busy ? T('Жүктеліп жатыр') : T('Фотоны қою')}</button>
      </div>
    </div>
  );
}
