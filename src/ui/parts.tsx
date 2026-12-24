import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { leaveIfSignedOut } from '../store';
import { T } from '../i18n';
import { explain } from '../text';

/** Runs one request at a time and keeps its error text. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const run = async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true; setBusy(true); setError('');
    try { await work(); } catch (e) { setError(explain(e)); leaveIfSignedOut(e); }
    running.current = false; setBusy(false);
  };
  return { busy, error, run, setError };
}

export function Secret({ label, value, onChange, autoFocus, numeric, autoComplete = 'off' }: {
  label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; numeric?: boolean; autoComplete?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <span className="secret">
        <input
          type={open ? 'text' : 'password'} value={value} autoFocus={autoFocus} autoComplete={autoComplete}
          inputMode={numeric ? 'numeric' : undefined} maxLength={numeric ? 8 : 100} autoCapitalize="off" spellCheck={false}
          onChange={(e) => onChange(numeric ? e.target.value.replace(/\D/g, '') : e.target.value)}
        />
        <button type="button" className="peek" aria-pressed={open} onClick={() => setOpen(!open)}>{open ? T('Жасыру') : T('Көрсету')}</button>
      </span>
    </label>
  );
}

export const Trouble = ({ text }: { text: string }) => <p className="trouble" role="alert">{text}</p>;

export function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'panel wide' : 'panel'} aria-label={title} onClose={onClose}
      onPointerDown={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="inside">
        <header><h2>{title}</h2><button className="x" onClick={() => ref.current?.close()} aria-label={T('Жабу')}>✕</button></header>
        {children}
      </div>
    </dialog>
  );
}

export const onSubmit = (work: () => void) => (e: FormEvent) => { e.preventDefault(); work(); };
