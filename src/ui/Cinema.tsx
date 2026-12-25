import { useEffect, useState } from 'react';
import { api } from '../api';
import { type Film, loadFilms, loud, seek, show, stopFilm, toggle, useFilm } from '../film';
import { T } from '../i18n';
import { useStore } from '../store';
import { explain } from '../text';
import { upload } from '../upload';
import { Dialog, onSubmit, Trouble, useTask } from './parts';
import { ToCabinet } from './Year';

export function Films({ editing }: { editing: boolean }) {
  const { set } = useStore();
  return <Dialog title={T('Кинотеатр')} wide onClose={() => { if (useStore.getState().panel === 'films') set({ panel: null }); }}><FilmList editing={editing} onShow={() => set({ panel: null })} /></Dialog>;
}

/** The list of films: to choose one, and with the cabinet open to add and remove. */
export function FilmList({ editing, onShow }: { editing: boolean; onShow?: () => void }) {
  const { list, playing } = useFilm();
  const [adding, setAdding] = useState(false), [gone, setGone] = useState<Film | null>(null), [error, setError] = useState('');
  const task = useTask();
  useEffect(() => { loadFilms().catch((e) => setError(explain(e))); }, []);
  const remove = (f: Film) => task.run(async () => { await api('items/trash', { id: f.id }); if (playing?.id === f.id) stopFilm(); await loadFilms(); setGone(f); });
  const undo = (f: Film) => task.run(async () => { await api('trash/restore', { id: f.id }); await loadFilms(); setGone(null); });
  return (
    <>
      {adding ? <Add onDone={() => setAdding(false)} /> : (
        <>
          {list.length === 0 && <p className="hint">{T('Әзірге фильм қосылмаған.')}</p>}
          <ul className="open">
            {list.map((f) => (
              <li key={f.id}><span>{f.title}</span>
                <div className="acts">
                  {onShow && <button className="chip" onClick={() => { show(f); onShow(); }}>{T('Көру')}</button>}
                  {editing && <button className="chip" disabled={task.busy} onClick={() => remove(f)}>{T('Алып тастау')}</button>}
                </div>
              </li>
            ))}
          </ul>
          {gone && <div className="line"><p>{T('«{0}» алынды.', gone.title)}</p><button className="chip" disabled={task.busy} onClick={() => undo(gone)}>{T('Қайтару')}</button></div>}
          {editing && <button className="main" onClick={() => { setGone(null); setAdding(true); }}>{T('Фильм қосу')}</button>}
          {!editing && <ToCabinet text={T('Фильмді басқару кабинетінде қосасың.')} />}
          <Trouble text={task.error || error} />
        </>
      )}
    </>
  );
}

function Add({ onDone }: { onDone: () => void }) {
  const [id] = useState(() => crypto.randomUUID()), [title, setTitle] = useState(''), [file, setFile] = useState<File | null>(null), [sent, setSent] = useState<string | null>(null);
  const [guests, setGuests] = useState(false), [share, setShare] = useState(0);
  const { busy, error, run, setError } = useTask();
  const choose = (f: File | null) => {
    setError(''); setSent(null); if (!f) return;
    if (!document.createElement('video').canPlayType(f.type)) { setFile(null); setError(T('Бұл браузер мұндай видеоны ойната алмайды. MP4 файл таңда.')); return; }
    setFile(f); if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, ''));
  };
  const submit = () => run(async () => {
    const stored = sent ?? await upload(file!, file!.name, setShare);
    setSent(stored); // if saving fails, the film is not sent a second time
    await api('items/save', { id, version: 0, kind: 'video', owner: 'shared', category: 'film', title: title.trim(), guest_visible: guests, data: { file: stored } });
    await api('items/attach', { item: id, file: stored });
    await loadFilms(); onDone();
  });
  return (
    <form onSubmit={onSubmit(submit)}>
      <div className="line">
        <p className="hint">{file ? `${file.name} · ${Math.max(1, Math.round(file.size / 1048576))} MB` : T('MP4 файл ең дұрысы.')}</p>
        <label className="chip file">{T(file ? 'Басқа файл' : 'Файл таңдау')}<input type="file" accept="video/*" disabled={busy} onChange={(e) => { choose(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label>
      </div>
      <label className="field"><span>{T('Аты')}</span><input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={guests} onChange={(e) => setGuests(e.target.checked)} />{T('Қонақ та көрсін')}</label>
      {busy && <progress value={share} max={1} />}
      {busy && <p className="hint">{T('Жүктеліп болғанша осы бетті жаппа.')}</p>}
      <div className="line start">
        <button className="main" disabled={busy || !file || !title.trim()}>{busy ? `${T('Жүктеліп жатыр')} ${Math.round(share * 100)}%` : T('Сақтау')}</button>
        <button type="button" className="chip" disabled={busy} onClick={onDone}>{T('Болдырмау')}</button>
      </div>
      <Trouble text={error} />
    </form>
  );
}

const clock = (s: number) => { const m = Math.floor(s / 60), h = Math.floor(m / 60), two = (n: number) => String(n).padStart(2, '0'); return h ? `${h}:${two(m % 60)}:${two(Math.floor(s % 60))}` : `${m}:${two(Math.floor(s % 60))}`; };

/** Under the film: play, time, sound, the whole view. */
export function Remote() {
  const { playing, going, waiting, at, long, volume, trouble } = useFilm(), { wide, set } = useStore();
  if (!playing) return null;
  return (
    <div className="remote" role="group" aria-label={playing.title}>
      <button className="round" onClick={toggle} aria-label={T(going ? 'Тоқтата тұру' : 'Ойнату')}><svg viewBox="0 0 24 24" aria-hidden>{going ? <path d="M8 5v14M16 5v14" /> : <path d="M7 4.5v15l12-7.5z" />}</svg></button>
      <div className="track">
        <p>{trouble ? T('Фильмді ашу мүмкін болмады.') : <><span>{playing.title}</span><span>{waiting ? T('Жүктеліп жатыр') : `${clock(at)} / ${clock(long)}`}</span></>}</p>
        <input type="range" aria-label={T('Уақыты')} min={0} max={long || 1} step={0.5} value={Math.min(at, long || 1)} disabled={!long} onChange={(e) => seek(Number(e.target.value))} />
      </div>
      <input className="sound" type="range" aria-label={T('Дауысы')} min={0} max={1} step={0.05} value={volume} onChange={(e) => loud(Number(e.target.value))} />
      <button className="chip" aria-pressed={wide} onClick={() => set({ wide: !wide })}>{T(wide ? 'Залға қайту' : 'Толық көру')}</button>
      <button className="chip" onClick={() => { stopFilm(); set({ wide: false }); }}>{T('Өшіру')}</button>
    </div>
  );
}
