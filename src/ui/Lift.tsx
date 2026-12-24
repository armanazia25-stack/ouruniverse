import { daysOf, useDays } from '../dates';
import { T } from '../i18n';
import { ride } from '../ride';
import { useStore } from '../store';
import { TOP, yearOf } from '../world/place';
import { Dialog } from './parts';

/** The buttons of the lift: home and every year. */
export function Lift() {
  const { storey, set } = useStore(), days = useDays((s) => s.list);
  return (
    <Dialog title={T('Қай жылға барамыз?')} onClose={() => { if (useStore.getState().panel === 'lift') set({ panel: null }); }}>
      <div className="floors">
        <button className="ground" aria-current={storey === 0 || undefined} disabled={storey === 0} onClick={() => ride(0)}>{T('Үй')}</button>
        {Array.from({ length: TOP }, (_, i) => TOP - i).map((s) => {
          const n = daysOf(days, yearOf(s)).length;
          return <button key={s} aria-current={storey === s || undefined} disabled={storey === s} onClick={() => ride(s)}>{yearOf(s)}{n > 0 && <small>{T('{0} күн', n)}</small>}</button>;
        })}
      </div>
    </Dialog>
  );
}
