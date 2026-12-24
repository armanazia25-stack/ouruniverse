import { useEffect, useState } from 'react';
import { api, type Me, type Profile } from '../api';
import { T } from '../i18n';
import { useStore } from '../store';
import { explain } from '../text';
import { upload } from '../upload';
import { Crop } from './Crop';
import { Dialog, onSubmit, Secret, Trouble, useTask } from './parts';
import { Speaker } from './Speaker';

interface State {
  guest: { enabled: boolean };
  visits: { now: number; today: number; total: number; days: { day: string; count: number }[] };
  open: { items: { id: string; title: string; owner: string }[]; rooms: { id: string; title: string; owner: string }[] };
  storageReady: boolean;
}

const TABS = { guests: 'Қонақтар', people: 'Кейіпкерлер', music: 'Музыка', passwords: 'Парольдер' } as const;

export default function Control() {
  const { set } = useStore();
  const [tab, setTab] = useState<keyof typeof TABS>('guests');
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');
  const load = () => api<State>('admin').then((s) => { setState(s); setError(''); }, (e) => setError(explain(e)));
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, []);
  return (
    <Dialog title={T('Басқару бөлмесі')} wide onClose={() => set({ panel: null })}>
      <div className="tabs" role="group" aria-label={T('Бөлімдер')}>
        {Object.entries(TABS).map(([id, name]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id as keyof typeof TABS)}>{T(name)}</button>
        ))}
      </div>
      <Trouble text={error} />
      {state && tab === 'guests' && <Guests state={state} reload={load} />}
      {state && tab === 'people' && <People storageReady={state.storageReady} />}
      {tab === 'music' && <Speaker />}
      {state && tab === 'passwords' && <Passwords reload={load} />}
    </Dialog>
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
