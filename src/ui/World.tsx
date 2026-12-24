import { lazy, Suspense, useEffect, useState } from 'react';
import { api, type Me } from '../api';
import { T } from '../i18n';
import { daysOf, loadDays, useDays } from '../dates';
import { useStore } from '../store';
import { loadFilms, useFilm } from '../film';
import { useMusic } from '../music';
import { small, yearOf } from '../world/place';
import { act } from '../world/player';
import { Films, Remote } from './Cinema';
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

/** Back to what edit mode was needed for. */
function next(): 'year' | 'films' | 'control' | null {
  const { spot, storey } = useStore.getState();
  return spot === 'films' ? 'films' : spot === 'desk' ? 'control' : storey > 0 && spot !== 'lift' ? 'year' : null;
}

function EditSwitch({ editing }: { editing: boolean }) {
  const [password, setPassword] = useState('');
  const { set } = useStore();
  const { busy, error, run } = useTask();
  const submit = () => run(async () => {
    const { editUntil } = await api<Me>('edit', { password });
    set({ me: { ...useStore.getState().me, editUntil: editUntil ?? null }, panel: editUntil ? next() : null });
  });
  return (
    <Dialog title={editing ? T('Өңдеуді өшіру') : T('Өңдеуді қосу')} onClose={() => set({ panel: null })}>
      <form onSubmit={onSubmit(submit)}>
        <p className="hint">{editing ? T('Өшіру үшін өңдеу паролін қайта енгіз.') : T('15 минут ештеңе істемесең, режим өздігінен өшеді.')}</p>
        <Secret label={T('Өңдеу паролі')} value={password} onChange={setPassword} autoFocus />
        <button className="main" disabled={busy || !password.trim()}>{editing ? T('Өшіру') : T('Қосу')}</button>
        <Trouble text={error} />
      </form>
    </Dialog>
  );
}

export function World() {
  const { me, panel, storey, spot, wide, set, signedOut } = useStore();
  const days = useDays((s) => s.list);
  const music = useMusic((s) => s.on), film = useFilm((s) => s.playing);
  const [left, setLeft] = useState(false);
  useEffect(() => { if (spot || storey > 0) setLeft(true); }, [spot, storey]);
  // Stepping into the lift is asking where to go
  useEffect(() => { if (spot === 'lift') { document.exitPointerLock?.(); set({ panel: 'lift' }); } }, [spot]);
  // The other person may be adding days right now
  useEffect(() => {
    const load = () => { if (!document.hidden) { loadDays().catch(() => {}); loadFilms().catch(() => {}); } }; // the next round tries again
    load(); const t = setInterval(load, 60_000);
    return () => { clearInterval(t); useDays.setState({ list: [] }); };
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
          {storey > 0 && <button className="chip" onClick={() => set({ panel: 'year' })}>{T('{0}: күндері {1}', yearOf(storey), daysOf(days, yearOf(storey)).length)}</button>}
          {admin && <button className={editing ? 'chip on' : 'chip'} aria-pressed={editing} onClick={() => set({ panel: 'edit' })}>{editing ? T('Өңдеу қосулы') : T('Өңдеу')}</button>}
          {admin && editing && <button className="chip" onClick={() => set({ panel: 'control' })}>{T('Басқару бөлмесі')}</button>}
          <button className="chip" onClick={() => api('logout', {}).then(signedOut, signedOut)}>{T('Шығу')}</button>
        </nav>
      </header>
      {!left && <p className="climb">{T('Ақ есіктен колидорға шық: онда кинотеатр, кабинет және кез келген жылға апаратын лифт бар.')}</p>}
      {spot && !panel && !wide && <button className="chip offer" onClick={act}>{{ lift: T('Жылды таңдау'), year: T('Күндерін ашу'), films: T('Фильм таңдау'), desk: T('Сайтты басқару'), speaker: T(music ? 'Музыканы өшіру' : 'Музыканы қосу') }[spot]}{!small && <kbd>E</kbd>}</button>}
      {film && (spot === 'films' || wide) && !panel && <Remote />}
      {!wide && <Touch />}
      {panel === 'edit' && <EditSwitch editing={editing} />}
      {panel === 'year' && <Year editing={editing} />}
      {panel === 'lift' && <Lift />}
      {panel === 'films' && <Films editing={editing} />}
      {panel === 'control' && editing && <Suspense><Control /></Suspense>}
    </>
  );
}

function ago(name: string, iso: string): string {
  const min = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 60) return T('{0} соңғы рет {1} минут бұрын кірді', name, min);
  if (min < 1440) return T('{0} соңғы рет {1} сағат бұрын кірді', name, Math.round(min / 60));
  return T('{0} соңғы рет {1} күн бұрын кірді', name, Math.round(min / 1440));
}
