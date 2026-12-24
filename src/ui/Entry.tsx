import { useEffect, useRef, useState } from 'react';
import { api, deviceId, type ProfileId } from '../api';
import { T } from '../i18n';
import { boot, useStore } from '../store';
import { DIVE_SECONDS } from '../world/beat';
import { onSubmit, Secret, Trouble, useTask } from './parts';

export function Gate() {
  const [password, setPassword] = useState('');
  const { busy, error, run } = useTask();
  const { set, refresh } = useStore();

  const submit = () => run(async () => {
    const { role } = await api<{ role: 'gate' | 'guest' }>('login', { password, device: deviceId() });
    await refresh();
    set({ phase: 'dive' });
    setTimeout(() => {
      if (useStore.getState().phase === 'dive') set({ phase: role === 'guest' ? 'world' : 'choose' });
    }, DIVE_SECONDS * 1000);
  });

  return (
    <form className="gate" onSubmit={onSubmit(submit)}>
      <h1>Our Universe</h1>
      <Secret label={T('Пароль')} value={password} onChange={setPassword} autoFocus autoComplete="current-password" />
      <button className="main" disabled={busy || !password.trim()}>{busy ? T('Ашылып жатыр') : T('Кіру')}</button>
      <Trouble text={error} />
    </form>
  );
}

export function Choose() {
  const { me, picked, set, refresh, signedOut } = useStore();
  const [pin, setPin] = useState(''), [again, setAgain] = useState('');
  const { busy, error, run, setError } = useTask();
  const who = me.profiles?.find((p) => p.id === picked);
  const creating = !!who && !who.hasPin;
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { setPin(''); setAgain(''); setError(''); form.current?.querySelector('input')?.focus(); }, [picked]);

  const submit = () => creating && pin !== again ? setError(T('Екі PIN бірдей емес.')) : run(async () => {
    await api('enter', { profile: picked, pin, ...(creating && { create: true }) });
    await refresh();
    set({ phase: 'world' });
  });

  const asGuest = () => run(async () => {
    await api('guest', { device: deviceId() });
    await refresh();
    set({ phase: 'world' });
  });

  return (
    <section className="choose" aria-label={T('Кейіпкер таңдау')}>
      {!who && <h1>{T('Кім болып кіресің?')}</h1>}
      {who && (
        <form ref={form} onSubmit={onSubmit(submit)}>
          <p className="hint">
            {creating ? T('{0}, өзіңе PIN ойлап тап: 4–8 сан. Оны тек өзің біл.', who.name) : T('{0}, PIN-іңді енгіз.', who.name)}
          </p>
          <div className="row">
            <Secret label={creating ? T('Жаңа PIN') : 'PIN'} value={pin} onChange={setPin} numeric autoComplete={creating ? 'new-password' : 'current-password'} />
            {creating && <Secret label={T('PIN-ді қайтала')} value={again} onChange={setAgain} numeric autoComplete="new-password" />}
          </div>
          <button className="main" disabled={busy || pin.length < 4 || (creating && again.length < 4)}>{busy ? T('Ашылып жатыр') : T('Кіру')}</button>
          <Trouble text={error} />
        </form>
      )}
      <div className="who">
        {(me.profiles ?? []).map((p) => (
          <button key={p.id} className={`name ${p.id}`} aria-pressed={picked === p.id} onClick={() => set({ picked: p.id as ProfileId })}>{p.name}</button>
        ))}
        <button className="name guest" disabled={busy} onClick={() => { set({ picked: null }); if (me.guestsOpen) asGuest(); else setError(T('Қонақ режимі қазір өшірулі. Оны басқару бөлмесінен қосуға болады.')); }}>{T('Қонақ')}</button>
      </div>
      {!who && <Trouble text={error} />}
      <button className="quiet" onClick={() => api('logout', {}).then(signedOut, signedOut)}>{T('Артқа')}</button>
    </section>
  );
}

export function Broken() {
  return (
    <section className="gate" role="alert">
      <h1>Our Universe</h1>
      <p className="hint">{T('Әлемге қосыла алмадық. Интернетті тексеріп, қайта көр.')}</p>
      <button className="main" onClick={boot}>{T('Қайта көру')}</button>
    </section>
  );
}
