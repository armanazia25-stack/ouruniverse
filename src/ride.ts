import { useStore } from './store';
import { DOORS, READY, yearOf } from './world/place';

/** Closes the lift, goes to the storey, opens it again. Long ways take only a little longer than short ones. */
export async function ride(to: number): Promise<void> {
  const from = useStore.getState().storey;
  if (useStore.getState().riding) return;
  useStore.setState({ panel: null });
  if (from === to) return;
  const step = (now: number) => useStore.setState({ riding: { from, to, now } }), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  step(from);
  for (let i = 0; DOORS.lift.open > 0 && i < 40; i++) await wait(60);
  const way = Math.abs(to - from), time = 700 + 1300 * Math.min(1, way / 12), frames = Math.min(way, 16);
  for (let i = 1; i <= frames; i++) { await wait(time / frames); if (!useStore.getState().riding) return; step(Math.round(from + ((to - from) * i) / frames)); }
  for (let i = 0; !READY.has(to ? 'museum' : 'hall') && i < 200; i++) await wait(100);
  await wait(250);
  if (useStore.getState().riding) useStore.setState({ storey: to, riding: null, ...(to && { year: yearOf(to) }) });
}
