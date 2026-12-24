import { Component, Fragment, lazy, type ReactNode, Suspense, useEffect, useState } from 'react';
import { language, T } from './i18n';
import { startMusic } from './music';
import { boot, startHeartbeat, useStore } from './store';
import { Corner } from './ui/Corner';
import { Broken, Choose, Gate } from './ui/Entry';
import { World } from './ui/World';

const Scene = lazy(() => import('./world/Scene'));

/** If a device cannot draw 3D, the person still gets in and reads why the world is missing. */
class SceneGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    return this.state.failed
      ? <p className="no3d">{T('Бұл құрылғы 3D әлемді көрсете алмады. Браузерді жаңартып немесе басқасын ашып көр.')}</p>
      : this.props.children;
  }
}

export function App() {
  const phase = useStore((s) => s.phase);
  const [lang, setLang] = useState(language);
  useEffect(() => { boot(); const stops = [startHeartbeat(), startMusic()]; return () => stops.forEach((s) => s()); }, []);
  return (
    <>
      <div className="stage"><SceneGuard><Suspense><Scene lang={lang} /></Suspense></SceneGuard></div>
      <main className={`at-${phase}`}>
        <Corner lang={lang} onLang={setLang} />
        <Fragment key={lang}>
        {phase === 'gate' && <Gate />}
        {phase === 'choose' && <Choose />}
        {phase === 'world' && <World />}
        {phase === 'broken' && <Broken />}
        </Fragment>
      </main>
    </>
  );
}
