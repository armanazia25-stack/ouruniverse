import { daysOf, useDays } from '../dates';
import { T } from '../i18n';
import { ride } from '../ride';
import { useStore } from '../store';
import { FIRST_YEAR, TOP, yearOf } from '../world/place';
import { Dialog } from './parts';

/** The buttons of the lift: home and every year. In the museum behind the corridor the walls change without a ride. */
export function Lift() {
  const { storey, room, year, set } = useStore(), here = room === 'museum' && !storey, now = here ? year - FIRST_YEAR + 1 : storey, days = useDays((s) => s.list);
  return (
    <Dialog title={T('Қай жылға барамыз?')} onClose={() => { if (useStore.getState().panel === 'lift') set({ panel: null }); }}>
      <div className="floors">
        {!here && <button className="ground" aria-current={storey === 0 || undefined} disabled={storey === 0} onClick={() => ride(0)}>{T('Үй')}</button>}
        {Array.from({ length: TOP }, (_, i) => TOP - i).map((s) => {
          const n = daysOf(days, yearOf(s)).length;
          return <button key={s} aria-current={now === s || undefined} disabled={now === s} onClick={() => (here ? set({ year: yearOf(s), panel: null }) : ride(s))}>{yearOf(s)}{n > 0 && <small>{T('{0} күн', n)}</small>}</button>;
        })}
      </div>
    </Dialog>
  );
}
