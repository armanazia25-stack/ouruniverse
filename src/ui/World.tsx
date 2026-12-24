import { lazy, Suspense, useEffect, useState } from 'react';
import { api, type Me } from '../api';
import { T } from '../i18n';
import { useStore } from '../store';
import { Dialog, onSubmit, Secret, Trouble, useTask } from './parts';
import { Touch } from './Touch';

const Control = lazy(() => import('./Control'));

/** Edit mode ends by itself; the page shows it at that very moment, not on the next request. */
function useEditing(): boolean {
  const { me, set } = useStore();
  const until = me.editUntil ? Date.parse(me.editUntil) : 0;
  useEffect(() => {
    if (!until) return;
    const t = setTimeout(() => set({ me: { ...useStore.getState().me, editUntil: null }, panel: null }), Math.max(0, until - Date.now()));
    return () => clearTimeout(t);
  }, [until]);
  return until > Date.now();
}

function EditSwitch({ editing }: { editing: boolean }) {
  const [password, setPassword] = useState('');
  const { set } = useStore();
  const { busy, error, run } = useTask();
  const submit = () => run(async () => {
    const { editUntil } = await api<Me>('edit', { password });
    set({ me: { ...useStore.getState().me, editUntil: editUntil ?? null }, panel: null });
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
  const { me, panel, set, signedOut } = useStore();
  const editing = useEditing();
  const mine = me.profiles?.find((p) => p.id === me.profile);
  const other = me.profiles?.find((p) => p.id !== me.profile);
  const admin = me.role === 'admin';
  const here = !!other?.lastSeen && Date.now() - Date.parse(other.lastSeen) < 100_000;
  return (
    <>
      <header className="bar">
        <p className="me">
          <strong>{admin ? mine?.name : T('Қонақ')}</strong>
          {admin && other && <span>{here ? T('{0} де осында', other.name) : other.lastSeen ? ago(other.name, other.lastSeen) : T('{0} әлі кірген жоқ', other.name)}</span>}
        </p>
        <nav>
          {admin && <button className={editing ? 'chip on' : 'chip'} aria-pressed={editing} onClick={() => set({ panel: 'edit' })}>{editing ? T('Өңдеу қосулы') : T('Өңдеу')}</button>}
          {admin && editing && <button className="chip" onClick={() => set({ panel: 'control' })}>{T('Басқару бөлмесі')}</button>}
          <button className="chip" onClick={() => api('logout', {}).then(signedOut, signedOut)}>{T('Шығу')}</button>
        </nav>
      </header>
      <Touch />
      {panel === 'edit' && <EditSwitch editing={editing} />}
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
