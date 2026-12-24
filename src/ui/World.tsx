import { lazy, Suspense, useEffect, useState } from 'react';
import { api, type Me } from '../api';
import { useStore } from '../store';
import { Dialog, onSubmit, Secret, Trouble, useTask } from './parts';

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
    <Dialog title={editing ? 'Өңдеуді өшіру' : 'Өңдеуді қосу'} onClose={() => set({ panel: null })}>
      <form onSubmit={onSubmit(submit)}>
        <p className="hint">{editing ? 'Өшіру үшін өңдеу паролін қайта енгіз.' : '15 минут ештеңе істемесең, режим өздігінен өшеді.'}</p>
        <Secret label="Өңдеу паролі" value={password} onChange={setPassword} autoFocus />
        <button className="block" disabled={busy || !password.trim()}>{editing ? 'Өшіру' : 'Қосу'}</button>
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
          <strong>{admin ? mine?.name : 'Қонақ'}</strong>
          {admin && other && <span>{here ? `${other.name} де осында` : other.lastSeen ? `${other.name} соңғы рет ${ago(other.lastSeen)}` : `${other.name} әлі кірген жоқ`}</span>}
        </p>
        <nav>
          {admin && <button className={editing ? 'chip on' : 'chip'} aria-pressed={editing} onClick={() => set({ panel: 'edit' })}>{editing ? 'Өңдеу қосулы' : 'Өңдеу'}</button>}
          {admin && editing && <button className="chip" onClick={() => set({ panel: 'control' })}>Басқару бөлмесі</button>}
          <button className="chip" onClick={() => api('logout', {}).then(signedOut, signedOut)}>Шығу</button>
        </nav>
      </header>
      {panel === 'edit' && <EditSwitch editing={editing} />}
      {panel === 'control' && editing && <Suspense><Control /></Suspense>}
    </>
  );
}

function ago(iso: string): string {
  const min = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 60) return `${min} минут бұрын кірді`;
  if (min < 1440) return `${Math.round(min / 60)} сағат бұрын кірді`;
  return `${Math.round(min / 1440)} күн бұрын кірді`;
}
