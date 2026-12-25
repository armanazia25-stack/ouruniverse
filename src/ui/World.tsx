import { lazy, Suspense, useEffect, useState } from 'react';
import { api, type Me } from '../api';
import { T } from '../i18n';
import { daysOf, loadDays, useDays } from '../dates';
import { useStore, yearNow } from '../store';
import { loadFilms, useFilm } from '../film';
import { useMusic } from '../music';
import { loadDreams, useDreams } from '../dreams';
import { small } from '../world/place';
import { act, go, open } from '../world/player';
import { Films, Remote } from './Cinema';
import { DreamBook } from './DreamBook';
import { Lift } from './Lift';
import { Dialog, onSubmit, Secret, Trouble, useTask } from './parts';
import { Touch } from './Touch';
import { Year } from './Year';

const Control = lazy(() => import('./Control'));

/** Edit mode ends by itself; the page shows it at that very moment, not on the next request. */
function useEditing(): boolean {
  const { me, set } = useStore();
  const until = me.editUntil ? Date.parse(me.editUntil) : 0;
  useEffect(() => {
    if (!until) return;
    const t = setTimeout(() => set({ me: { ...useStore.getState().me, editUntil: null }, panel: ['edit', 'control'].includes(useStore.getState().panel ?? '') ? null : useStore.getState().panel }), Math.max(0, until - Date.now()));
    return () => clearTimeout(t);
  }, [until]);
  return until > Date.now();
}

/** The password of the cabinet. While it is open, everything on the site can be changed. */
function Unlock() {
  const [password, setPassword] = useState('');
  const { set } = useStore();
  const { busy, error, run } = useTask();
  const submit = () => run(async () => {
    const { editUntil } = await api<Me>('edit', { password });
    const { spot } = useStore.getState();
    set({ me: { ...useStore.getState().me, editUntil: editUntil ?? null }, panel: spot === 'desk' ? 'control' : null });
  });
  return (
    <Dialog title={T('Басқару кабинеті')} onClose={() => { if (useStore.getState().panel === 'edit') set({ panel: null }); }}>
      <form onSubmit={onSubmit(submit)}>
        <p className="hint">{T('Сайтты осы бөлмеде басқарасың. 15 минут ештеңе істемесең, есік қайта құлыпталады.')}</p>
        <Secret label={T('Кабинет паролі (өңдеу паролі)')} value={password} onChange={setPassword} autoFocus />
        <button className="main" disabled={busy || !password.trim()}>{T('Ашу')}</button>
        <Trouble text={error} />
      </form>
    </Dialog>
  );
}

const PLACES = { home: 'Үй', cinema: 'Кинотеатр', museum: 'Музей', dream: 'Армандар мен ойлар', cabinet: 'Басқару кабинеті', lift: 'Лифт, жылдар' } as const;
/** Every room by name, for those who do not feel like walking. */
function Rooms() {
  const { me, room, storey, set } = useStore();
  return (
    <Dialog title={T('Қай бөлмеге барамыз?')} onClose={() => { if (useStore.getState().panel === 'rooms') set({ panel: null }); }}>
      <div className="rooms">
        {(Object.keys(PLACES) as (keyof typeof PLACES)[]).filter((id) => id !== 'cabinet' || me.role === 'admin').map((id) => (
          <button key={id} aria-current={(room === id && !storey) || undefined} onClick={() => go(id)}>{T(PLACES[id])}</button>
        ))}
      </div>
    </Dialog>
  );
}

export function World() {
  const { me, panel, spot, seat, room, going, wide, signedOut } = useStore(), year = useStore(yearNow);
  const days = useDays((s) => s.list);
  const music = useMusic((s) => s.on), film = useFilm((s) => s.playing);
  const [left, setLeft] = useState(false);
  useEffect(() => { if (room !== 'home') setLeft(true); }, [room]);
  // Stepping into the lift is asking where to go
  useEffect(() => { if (spot === 'lift') open('lift'); }, [spot]);
  // The other person may be adding something right now
  useEffect(() => {
    const load = () => { if (!document.hidden) for (const one of [loadDays, loadFilms, loadDreams]) one().catch(() => {}); }; // the next round tries again
    load(); const t = setInterval(load, 60_000);
    return () => { clearInterval(t); useDays.setState({ list: [] }); useDreams.setState({ list: [] }); };
  }, []);
  const editing = useEditing();
  const mine = me.profiles?.find((p) => p.id === me.profile);
  const other = me.profiles?.find((p) => p.id !== me.profile);
  const admin = me.role === 'admin';
  const here = !!other?.lastSeen && Date.now() - Date.parse(other.lastSeen) < 100_000;
  return (
    <>
      <header className={wide ? 'bar away' : 'bar'}>
        <p className="me">
          <strong>{admin ? mine?.name : T('Қонақ')}</strong>
          {admin && other && <span>{here ? T('{0} де осында', other.name) : other.lastSeen ? ago(other.name, other.lastSeen) : T('{0} әлі кірген жоқ', other.name)}</span>}
        </p>
        <nav>
          <button className="chip strong" onClick={() => open('rooms')}>{T('Бөлмелер')}</button>
          {room === 'museum' && <button className="chip" onClick={() => open('lift')}>{T('Жыл: {0}', year)}</button>}
          {room === 'museum' && <button className="chip" onClick={() => open('year')}>{T('Күндер: {0}', daysOf(days, year).length)}</button>}
          <button className="chip" onClick={() => api('logout', {}).then(signedOut, signedOut)}>{T('Шығу')}</button>
        </nav>
      </header>
      {!left && <p className="climb">{T('Ақ есіктен колидорға шық немесе «Бөлмелер» түймесін бас.')}</p>}
      {!panel && !wide && !going && (seat !== null || spot) && (
        <div className="offers">
          {(seat !== null || spot === 'seat') && <button className="chip offer" onClick={act}>{T(seat !== null ? 'Тұру' : 'Осы орынға отыру')}{key('E')}</button>}
          {spot === 'seat' || spot === 'films' ? <button className={spot === 'films' && seat === null ? 'chip offer' : 'chip offer calm'} onClick={() => open('films')}>{T('Фильм таңдау')}{key('F')}</button>
            : spot && <button className="chip offer" onClick={act}>{{ lift: T('Жылды таңдау'), year: T('Күндерін ашу'), desk: T('Сайтты басқару'), lock: T('Кабинетті ашу'), dreams: T('Армандарды ашу'), speaker: T(music ? 'Музыканы өшіру' : 'Музыканы қосу') }[spot]}{key('E')}</button>}
        </div>
      )}
      {film && (room === 'cinema' || wide) && !panel && <Remote />}
      {!wide && <Touch />}
      <div className={going ? 'veil on' : 'veil'} role="status">{going && <p>{T('Бөлме дайындалып жатыр')}</p>}</div>
      {panel === 'edit' && <Unlock />}
      {panel === 'rooms' && <Rooms />}
      {panel === 'year' && <Year editing={editing} />}
      {panel === 'lift' && <Lift />}
      {panel === 'films' && <Films editing={editing} />}
      {panel === 'dreams' && <DreamBook />}
      {panel === 'control' && editing && <Suspense><Control /></Suspense>}
    </>
  );
}

const key = (name: string) => !small && <kbd>{name}</kbd>;

function ago(name: string, iso: string): string {
  const min = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 60) return T('{0} соңғы рет {1} минут бұрын кірді', name, min);
  if (min < 1440) return T('{0} соңғы рет {1} сағат бұрын кірді', name, Math.round(min / 60));
  return T('{0} соңғы рет {1} күн бұрын кірді', name, Math.round(min / 1440));
}
