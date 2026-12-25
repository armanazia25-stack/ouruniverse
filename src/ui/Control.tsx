import { useEffect, useState } from 'react';
import { api, type Me, type Profile } from '../api';
import { T } from '../i18n';
import { daysOf, loadDays, useDays } from '../dates';
import { loadDreams } from '../dreams';
import { loadFilms } from '../film';
import { useStore, yearNow } from '../store';
import { explain } from '../text';
import { upload } from '../upload';
import { TOP, yearOf } from '../world/place';
import { FilmList } from './Cinema';
import { Crop } from './Crop';
import { Dialog, onSubmit, Secret, Trouble, useTask } from './parts';
import { Speaker } from './Speaker';
import { Days } from './Year';

interface State {
  guest: { enabled: boolean };
  visits: { now: number; today: number; total: number; days: { day: string; count: number }[] };
  open: { items: { id: string; title: string; owner: string }[]; rooms: { id: string; title: string; owner: string }[] };
  storageReady: boolean;
}

const TABS = { days: 'Күндер', films: 'Фильмдер', trash: 'Себет', guests: 'Қонақтар', people: 'Кейіпкерлер', music: 'Музыка', passwords: 'Парольдер' } as const;

export default function Control() {
  const { set } = useStore(), lock = useTask();
  const [tab, setTab] = useState<keyof typeof TABS>('days');
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');
  const load = () => api<State>('admin').then((s) => { setState(s); setError(''); }, (e) => setError(explain(e)));
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, []);
  return (
    <Dialog title={T('Басқару кабинеті')} wide onClose={() => { if (useStore.getState().panel === 'control') set({ panel: null }); }}>
      <div className="tabs many" role="group" aria-label={T('Бөлімдер')}>
        {Object.entries(TABS).map(([id, name]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id as keyof typeof TABS)}>{T(name)}</button>
        ))}
      </div>
      <Trouble text={error} />
      {tab === 'days' && <Museum />}
      {tab === 'films' && <FilmList editing />}
      {tab === 'trash' && <Trash />}
      {state && tab === 'guests' && <Guests state={state} reload={load} />}
      {state && tab === 'people' && <People storageReady={state.storageReady} />}
      {tab === 'music' && <Speaker />}
      {state && tab === 'passwords' && <Passwords reload={load} />}
      <div className="line foot"><p className="hint">{T('Кеткенде кабинетті құлыптап кет.')}</p><button className="chip" disabled={lock.busy} onClick={() => lock.run(async () => { await api('edit/off', {}); set({ me: { ...useStore.getState().me, editUntil: null }, panel: null }); })}>{T('Кабинетті құлыптау')}</button></div>
      <Trouble text={lock.error} />
    </Dialog>
  );
}

/** Days of any year, without walking to the museum. */
function Museum() {
  const [year, setYear] = useState(() => yearNow(useStore.getState())), days = useDays((s) => s.list);
  return (
    <>
      <label className="field"><span>{T('Қай жыл?')}</span>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {Array.from({ length: TOP }, (_, i) => yearOf(TOP - i)).map((y) => { const n = daysOf(days, y).length; return <option key={y} value={y}>{n ? `${y} · ${T('{0} күн', n)}` : y}</option>; })}
        </select>
      </label>
      <Days key={year} year={year} editing />
    </>
  );
}

interface Gone { id: string; kind: string; title: string; can_purge: boolean; gone_at: string }
/** What was removed waits here for thirty days. */
function Trash() {
  const [list, setList] = useState<Gone[] | null>(null), [sure, setSure] = useState<string | null>(null), { busy, error, run } = useTask();
  const load = async () => setList((await api<{ items: Gone[] }>('trash')).items);
  useEffect(() => { run(load); }, []);
  const after = async () => { await load(); await Promise.all([loadDays(), loadFilms(), loadDreams()]); };
  return (
    <>
      <p className="hint">{T(list?.length === 0 ? 'Себет бос.' : 'Алынған заттар 30 күн сақталады.')}</p>
      <ul className="open">
        {list?.map((g) => (
          <li key={g.id}><span>{g.title || T('Атаусыз')}<small>{T('{0} күннен кейін жойылады', Math.max(0, Math.ceil((Date.parse(g.gone_at) - Date.now()) / 86400_000)))}</small></span>
            <div className="acts">
              <button className="chip" disabled={busy} onClick={() => run(async () => { await api('trash/restore', { id: g.id }); await after(); })}>{T('Қайтару')}</button>
              {g.can_purge && (sure === g.id
                ? <button className="chip strong" disabled={busy} onClick={() => run(async () => { await api('trash/purge', { id: g.id }); setSure(null); await after(); })}>{T('Иә, мүлдем жою')}</button>
                : <button className="chip" disabled={busy} onClick={() => setSure(g.id)}>{T('Мүлдем жою')}</button>)}
            </div>
          </li>
        ))}
      </ul>
      <Trouble text={error} />
    </>
  );
}

function Guests({ state, reload }: { state: State; reload: () => Promise<void> }) {
  const { busy, error, run } = useTask();
  const { guest, visits, open } = state;
  const list = [...open.rooms.map((r) => ({ ...r, table: 'rooms' })), ...open.items.map((i) => ({ ...i, table: 'items' }))];
  return (
    <>
      <dl className="counts">
        <div><dt>{T('Қазір осында')}</dt><dd>{visits.now}</dd></div>
        <div><dt>{T('Бүгін')}</dt><dd>{visits.today}</dd></div>
        <div><dt>{T('Барлығы')}</dt><dd>{visits.total}</dd></div>
      </dl>
      <p className="hint">{T('Сан қонақтың құрылғысы бойынша есептеледі.')}</p>
      <div className="line">
        <p>{T(guest.enabled ? 'Қонақ режимі қосулы: бірінші парольді білген адам PIN-сіз кіреді.' : 'Қонақ режимі өшірулі.')}</p>
        <button className="chip" disabled={busy}
          onClick={() => run(async () => { await api('admin/guests', { enabled: !guest.enabled }); await reload(); })}>
          {T(guest.enabled ? 'Өшіру' : 'Қосу')}
        </button>
      </div>
      <h3>{T('Қонаққа ашық заттар')}</h3>
      {list.length === 0 && <p className="hint">{T('Әзірге ештеңе ашылмаған, қонақ тек әлемнің өзін көреді.')}</p>}
      <ul className="open">
        {list.map((i) => (
          <li key={i.id}><span>{i.title || T('Атаусыз')}</span>
            <button className="chip" disabled={busy} onClick={() => run(async () => { await api('admin/close', { table: i.table, id: i.id }); await reload(); })}>{T('Жабу')}</button>
          </li>
        ))}
      </ul>
      <Trouble text={error} />
    </>
  );
}

function Person({ p, storageReady }: { p: Profile; storageReady: boolean }) {
  const [name, setName] = useState(p.name);
  const [photo, setPhoto] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const { busy, error, run } = useTask();
  const save = (body: object) => run(async () => {
    setNote('');
    await api<Me>('admin/character', { id: p.id, ...body });
    await useStore.getState().refresh();
    setNote(T('Сақталды'));
  });
  return (
    <form className="person" onSubmit={onSubmit(() => save({ name }))}>
      <label className="field"><span>{T('Есімі')}</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
      {storageReady ? (
        <div className="line">
          <label className="chip file">{p.avatar ? T('Фотоны ауыстыру') : T('Фото қою')}
            <input type="file" accept="image/*" onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          </label>
          {p.avatar && <button type="button" className="chip" disabled={busy} onClick={() => save({ avatar: null })}>{T('Фотоны алу')}</button>}
        </div>
      ) : <p className="hint">{T('Фото қою үшін алдымен файл қоймасын қосу керек.')}</p>}
      {photo && <Crop file={photo} onCancel={() => setPhoto(null)} onDone={(blob) => run(async () => {
        setNote('');
        const avatar = await upload(blob, `${p.id}.jpg`, () => {});
        await api('admin/character', { id: p.id, avatar });
        await useStore.getState().refresh();
        setPhoto(null); setNote(T('Сақталды'));
      })} busy={busy} />}
      <button className="main" disabled={busy || !name.trim()}>{T('Сақтау')}</button>
      <p className="saved" role="status">{note}</p>
      <Trouble text={error} />
    </form>
  );
}

function People({ storageReady }: { storageReady: boolean }) {
  const { me } = useStore();
  return <div className="people">{me.profiles?.map((p) => <Person key={p.id} p={p} storageReady={storageReady} />)}</div>;
}

const DOORS = {
  main: ['Кіру паролі', 'Ауыстырсаң, басқа құрылғылардың бәрі шығарылады.'],
  edit: ['Өңдеу паролі', 'Ауыстырсаң, басқа құрылғыларда өңдеу өшеді.'],
} as const;

function Passwords({ reload }: { reload: () => Promise<void> }) {
  const [which, setWhich] = useState<keyof typeof DOORS>('main');
  const [next, setNext] = useState(''), [current, setCurrent] = useState('');
  const [note, setNote] = useState('');
  const { busy, error, run } = useTask();
  return (
    <>
      <form onSubmit={onSubmit(() => run(async () => {
        setNote('');
        await api('admin/passwords', { which, next, current });
        setNext(''); setCurrent(''); setNote(T('Пароль ауыстырылды'));
        await reload();
      }))}>
        <fieldset className="doors"><legend>{T('Қай пароль?')}</legend>
          {Object.entries(DOORS).map(([id, [name]]) => (
            <label key={id}><input type="radio" name="door" checked={which === id} onChange={() => { setWhich(id as keyof typeof DOORS); setNote(''); }} />{T(name)}</label>
          ))}
        </fieldset>
        <p className="hint">{T(DOORS[which][1])}</p>
        <div className="row">
          <Secret label={T('Жаңа пароль')} value={next} onChange={setNext} autoComplete="new-password" />
          <Secret label={T('Қазіргі өңдеу паролі')} value={current} onChange={setCurrent} />
        </div>
        <button className="main" disabled={busy || next.trim().length < 6 || !current.trim()}>{T('Ауыстыру')}</button>
        <p className="saved" role="status">{note}</p>
        <Trouble text={error} />
      </form>
      <Pin />
    </>
  );
}

function Pin() {
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [note, setNote] = useState('');
  const { busy, error, run } = useTask();
  return (
    <form onSubmit={onSubmit(() => run(async () => {
      setNote('');
      await api('pin', { current, next });
      setCurrent(''); setNext(''); setNote(T('PIN ауыстырылды'));
    }))}>
      <h3>{T('Менің PIN-ім')}</h3>
      <div className="row">
        <Secret label={T('Қазіргі PIN')} value={current} onChange={setCurrent} numeric />
        <Secret label={T('Жаңа PIN')} value={next} onChange={setNext} numeric autoComplete="new-password" />
      </div>
      <button className="main" disabled={busy || current.length < 4 || next.length < 4}>{T('PIN-ді ауыстыру')}</button>
      <p className="saved" role="status">{note}</p>
      <Trouble text={error} />
    </form>
  );
}
