import { LANGS, type Lang, speak, T } from '../i18n';
import { useMusic } from '../music';

/** Language and music, within reach on every screen. */
export function Corner({ lang, onLang }: { lang: Lang; onLang: (l: Lang) => void }) {
  const on = useMusic((s) => s.on);
  return (
    <div className="corner">
      <button className={on ? 'round on' : 'round'} aria-pressed={on} aria-label={T(on ? 'Музыканы өшіру' : 'Музыканы қосу')} title={T(on ? 'Музыканы өшіру' : 'Музыканы қосу')}
        onClick={() => useMusic.setState({ on: !on })}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M9 18V6l10-2v11.5" /><ellipse cx="6.6" cy="18" rx="2.6" ry="2.1" /><ellipse cx="16.6" cy="15.6" rx="2.6" ry="2.1" />{!on && <path d="M3.5 3.5l17 17" />}</svg>
      </button>
      <div className="langs" role="group" aria-label={T('Тіл')}>
        {(Object.keys(LANGS) as Lang[]).map((l) => (
          <button key={l} lang={l} aria-pressed={lang === l} title={LANGS[l]} aria-label={LANGS[l]} onClick={() => { speak(l); onLang(l); }}>{{ kk: 'Қаз', ru: 'Рус', en: 'Eng' }[l]}</button>
        ))}
      </div>
    </div>
  );
}
