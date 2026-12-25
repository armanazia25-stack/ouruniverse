import { useEffect, useState } from 'react';
import { api } from '../api';
import { dreams, loadDreams, type Page, thoughts, useDreams } from '../dreams';
import { T } from '../i18n';
import { useStore } from '../store';
import { explain } from '../text';
import { STATUS } from '../world/Dreams';
import { Dialog, onSubmit, Trouble, useTask } from './parts';

const KINDS = { dream: 'Армандар', thought: 'Ойлар' } as const;
type Kind = keyof typeof KINDS;

/** What we dream of and what we think: to read, write and change, without any other password. */
export function DreamBook() {
  const { me, set } = useStore(), all = useDreams((s) => s.list), admin = me.role === 'admin';
  const [kind, setKind] = useState<Kind>('dream'), [form, setForm] = useState<Page | 'new' | null>(null), [gone, setGone] = useState<Page | null>(null), [error, setError] = useState('');
  const task = useTask(), list = kind === 'dream' ? dreams(all) : thoughts(all);
  useEffect(() => { loadDreams().catch((e) => setError(explain(e))); }, []);
  const name = (id: string) => me.profiles?.find((p) => p.id === id)?.name ?? '';
  const remove = (p: Page) => task.run(async () => { await api('items/trash', { id: p.id }); await loadDreams(); setGone(p); });
  const undo = (p: Page) => task.run(async () => { await api('trash/restore', { id: p.id }); await loadDreams(); setGone(null); });
  return (
    <Dialog title={T('Армандар мен ойлар')} wide onClose={() => set({ panel: null })}>
      {form ? <Write key={form === 'new' ? 'new' : form.id} page={form === 'new' ? null : form} kind={kind} onDone={() => setForm(null)} /> : (
        <>
          <div className="tabs" role="group" aria-label={T('Бөлімдер')}>
            {(Object.keys(KINDS) as Kind[]).map((k) => <button key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setGone(null); }}>{T(KINDS[k])}</button>)}
          </div>
          {admin && <button className="main" onClick={() => { setGone(null); setForm('new'); }}>{T(kind === 'dream' ? 'Арман жазу' : 'Ой жазу')}</button>}
          {list.length === 0 && <p className="hint">{T(kind === 'dream' ? 'Әзірге арман жазылмаған.' : 'Әзірге ой жазылмаған.')}</p>}
          <ul className="pages">
            {list.map((p) => (
              <li key={p.id} data-by={p.author}>
                <p className="by">{name(p.author)}{p.status && <b data-status={p.status}>{T(STATUS[p.status])}</b>}</p>
                <h3>{p.title}</h3>
                {p.body && <p className="more">{p.body}</p>}
                {admin && <div className="acts"><button className="chip" onClick={() => { setGone(null); setForm(p); }}>{T('Өзгерту')}</button><button className="chip" disabled={task.busy} onClick={() => remove(p)}>{T('Алып тастау')}</button></div>}
              </li>
            ))}
          </ul>
          {gone && <div className="line"><p>{T('«{0}» алынды.', gone.title)}</p><button className="chip" disabled={task.busy} onClick={() => undo(gone)}>{T('Қайтару')}</button></div>}
          <Trouble text={task.error || error} />
        </>
      )}
    </Dialog>
  );
}

function Write({ page, kind, onDone }: { page: Page | null; kind: Kind; onDone: () => void }) {
  const [id] = useState(() => page?.id ?? crypto.randomUUID());
  const [title, setTitle] = useState(page?.title ?? ''), [body, setBody] = useState(page?.body ?? ''), [status, setStatus] = useState<keyof typeof STATUS>(page?.status ?? 'dream');
  const { busy, error, run } = useTask();
  const submit = () => run(async () => {
    await api('items/save', { id, version: page?.version ?? 0, kind: 'dream', owner: 'shared', category: kind, title: title.trim(), body: body.trim(), status: kind === 'dream' ? status : null });
    await loadDreams(); onDone();
  });
  return (
    <form onSubmit={onSubmit(submit)}>
      <label className="field"><span>{T(kind === 'dream' ? 'Не армандайсың?' : 'Не ойлап жүрсің?')}</span><input value={title} maxLength={120} autoFocus onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>{T('Толығырақ (міндетті емес)')}</span><textarea rows={6} value={body} maxLength={20000} onChange={(e) => setBody(e.target.value)} /></label>
      {kind === 'dream' && (
        <div className="tabs" role="group" aria-label={T('Қай кезеңде?')}>
          {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((s) => <button type="button" key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{T(STATUS[s])}</button>)}
        </div>
      )}
      <div className="line start">
        <button className="main" disabled={busy || !title.trim()}>{T(busy ? 'Сақталып жатыр' : 'Сақтау')}</button>
        <button type="button" className="chip" disabled={busy} onClick={onDone}>{T('Болдырмау')}</button>
      </div>
      <Trouble text={error} />
    </form>
  );
}
