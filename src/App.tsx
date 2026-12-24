import { Component, lazy, type ReactNode, Suspense, useEffect } from 'react';
import { boot, startHeartbeat, useStore } from './store';
import { Broken, Choose, Gate } from './ui/Entry';
import { World } from './ui/World';

const Scene = lazy(() => import('./world/Scene'));

/** If a device cannot draw 3D, the person still gets in and reads why the world is missing. */
class SceneGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    return this.state.failed
      ? <p className="no3d">Бұл құрылғы 3D әлемді көрсете алмады. Браузерді жаңартып немесе басқасын ашып көр.</p>
      : this.props.children;
  }
}

export function App() {
  const phase = useStore((s) => s.phase);
  useEffect(() => { boot(); return startHeartbeat(); }, []);
  return (
    <>
      <div className="stage"><SceneGuard><Suspense><Scene /></Suspense></SceneGuard></div>
      <div className={phase === 'dive' ? 'flash go' : 'flash'} aria-hidden />
      <main className={`at-${phase}`}>
        {phase === 'gate' && <Gate />}
        {phase === 'choose' && <Choose />}
        {phase === 'world' && <World />}
        {phase === 'broken' && <Broken />}
      </main>
    </>
  );
}
