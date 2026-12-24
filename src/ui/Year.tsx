import { useEffect, useState } from 'react';
import { api } from '../api';
import { type Day, dayName, daysOf, loadDays, photo, useDays } from '../dates';
import { T } from '../i18n';
import { useStore } from '../store';
import { explain } from '../text';
import { uploadPhoto } from '../upload';
import { yearOf } from '../world/place';
import { Dialog, onSubmit, Trouble, useTask } from './parts';

/** The days of one year as a list: to read up close, and in edit mode to add and change. */
export function Year({ editing }: { editing: boolean }) {
  const { set, me } = useStore();
  const [year] = useState(() => yearOf(useStore.getState().storey));
  const days = daysOf(useDays((s) => s.list), year);
  const [form, setForm] = useState<Day | 'new' | null>(null);
  const [gone, setGone] = useState<Day | null>(null);
  const [error, setError] = useState('');
  const task = useTask();
  useEffect(() => { loadDays().catch((e) => setError(explain(e))); }, []);

  const remove = (d: Day) => task.run(async () => { await api('items/trash', { id: d.id }); await loadDays(); setGone(d); });
  const undo = (d: Day) => task.run(async () => { await api('trash/restore', { id: d.id }); await loadDays(); setGone(null); });

  return (
    <Dialog title={String(year)} wide onClose={() => set({ panel: null })}>
      {form ? <DayForm key={form === 'new' ? 'new' : form.id} day={form === 'new' ? null : form} year={year} onDone={() => setForm(null)} /> : (
        <>
          {days.length === 0 && <p className="hint">{T('Бұл жылда әзірге күн жазылмаған.')}</p>}
          <ul className="days">
            {days.map((d) => (
              <li key={d.id}>
                {d.data.photo && <Shot file={d.data.preview ?? d.data.photo} alt={d.title} />}
                <div>
                  <h3>{dayName(d.happened_on)}</h3>
                  <p className="what">{d.title}</p>
                  {d.body && <p className="more">{d.body}</p>}
                  {editing && (
                    <div className="acts">
                      <button className="chip" onClick={() => { setGone(null); setForm(d); }}>{T('Өзгерту')}</button>
                      <button className="chip" disabled={task.busy} onClick={() => remove(d)}>{T('Алып тастау')}</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {gone && <div className="line"><p>{T('«{0}» алынды.', gone.title)}</p><button className="chip" disabled={task.busy} onClick={() => undo(gone)}>{T('Қайтару')}</button></div>}
          {editing && <button className="main" onClick={() => { setGone(null); setForm('new'); }}>{T('Күн қосу')}</button>}
          {!editing && me.role === 'admin' && <div className="line"><p className="hint">{T('Күн қосу үшін алдымен өңдеуді қос.')}</p><button className="chip" onClick={() => set({ panel: 'edit' })}>{T('Өңдеуді қосу')}</button></div>}
          <Trouble text={task.error || error} />
        </>
      )}
    </Dialog>
  );
}

function Shot({ file, alt }: { file: string; alt: string }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let live = true;
    if (canvas) photo(file).then((b) => { if (live) { canvas.width = b.width; canvas.height = b.height; canvas.getContext('2d')!.drawImage(b, 0, 0); } }, () => {});
    return () => { live = false; };
  }, [canvas, file]);
  return <canvas ref={setCanvas} role="img" aria-label={alt} />;
}

function DayForm({ day, year, onDone }: { day: Day | null; year: number; onDone: () => void }) {
  const [id] = useState(() => day?.id ?? crypto.randomUUID());
  const [on, setOn] = useState(day?.happened_on ?? ''), [title, setTitle] = useState(day?.title ?? ''), [body, setBody] = useState(day?.body ?? '');
  const [guests, setGuests] = useState(day?.guest_visible ?? false), [data, setData] = useState(day?.data ?? {}), [file, setFile] = useState<File | null>(null);
  const [share, setShare] = useState(0), [saved, setSaved] = useState(false);
  const { busy, error, run } = useTask();
  const right = on.startsWith(`${year}-`);

  const submit = () => run(async () => {
    let pics = data;
    if (file) {
      pics = await uploadPhoto(file, setShare);
      setData(pics); setFile(null); // if saving fails, the photo is not sent a second time
    }
    const version = day?.version ?? 0;
    const row = { happened_on: on, title: title.trim(), body: body.trim(), guest_visible: guests, category: 'date', data: pics };
    await api('items/save', { id, version, kind: 'memory', owner: 'shared', ...row });
    if (pics.photo && pics.photo !== day?.data.photo) await api('items/attach', { item: id, file: pics.photo });
    setSaved(true);
    await loadDays();
    onDone();
  });

  return (
    <form onSubmit={onSubmit(submit)}>
      <label className="field"><span>{T('Күні')}</span><input type="date" required value={on} min={`${year}-01-01`} max={`${year}-12-31`} onChange={(e) => setOn(e.target.value)} /></label>
      <label className="field"><span>{T('Не болды?')}</span><input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>{T('Толығырақ (міндетті емес)')}</span><textarea rows={4} value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} /></label>
      <div className="line">
        <p className="hint">{file ? file.name : data.photo ? T('Фото қойылған') : T('Фотосыз да болады')}</p>
        <label className="chip file">{file || data.photo ? T('Фотоны ауыстыру') : T('Фото қою')}
          <input type="file" accept="image/*" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        </label>
        {(file || data.photo) && <button type="button" className="chip" onClick={() => { setFile(null); setData({}); }}>{T('Фотоны алу')}</button>}
      </div>
      <label className="check"><input type="checkbox" checked={guests} onChange={(e) => setGuests(e.target.checked)} />{T('Қонақ та көрсін')}</label>
      <div className="line start">
        <button className="main" disabled={busy || saved || !right || !title.trim()}>{busy ? file ? `${T('Жүктеліп жатыр')} ${Math.round(share * 100)}%` : T('Сақталып жатыр') : T('Сақтау')}</button>
        <button type="button" className="chip" disabled={busy} onClick={onDone}>{T('Болдырмау')}</button>
      </div>
      <Trouble text={error} />
    </form>
  );
}
