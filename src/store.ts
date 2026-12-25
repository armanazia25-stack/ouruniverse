import { create } from 'zustand';
import { api, ApiError, type Me, type ProfileId } from './api';
import { FIRST_YEAR, type RoomId, yearOf } from './world/place';

/** gate: password, choose: pick a character, world: inside the house */
export type Phase = 'loading' | 'broken' | 'gate' | 'choose' | 'world';

interface State {
  phase: Phase;
  me: Me;
  picked: ProfileId | null;
  avatars: Partial<Record<ProfileId, string>>;
  panel: 'edit' | 'control' | 'year' | 'lift' | 'films' | 'dreams' | 'rooms' | null;
  /** What can be done where the person stands. */
  spot: 'lift' | 'year' | 'films' | 'seat' | 'desk' | 'lock' | 'speaker' | 'dreams' | null;
  /** The armchair the person sits in, by its number. */
  seat: number | null;
  /** The room the person is in. */
  room: RoomId;
  /** The room that is being got ready for the person who chose it. */
  going: RoomId | null;
  /** The year shown in the museum behind the corridor. */
  year: number;
  /** The film fills the view. */
  wide: boolean;
  /** The storey the person is on; 0 is the corridor with the rooms. */
  storey: number;
  /** The lift on its way: from, to and the storey it is passing. */
  riding: { from: number; to: number; now: number } | null;
  set: (s: Partial<State>) => void;
  refresh: () => Promise<Me>;
  signedOut: () => void;
}

export const useStore = create<State>((set, get) => ({
  phase: 'loading',
  me: { role: 'none' },
  picked: null,
  avatars: {},
  panel: null,
  spot: null,
  seat: null,
  room: 'home',
  going: null,
  year: FIRST_YEAR,
  wide: false,
  storey: 0,
  riding: null,
  set,
  refresh: async () => {
    const me = await api<Me>('me');
    set({ me });
    for (const p of me.profiles ?? []) {
      if (!p.avatar) set({ avatars: { ...get().avatars, [p.id]: undefined } });
      else {
        api<{ url: string }>(`files/link?id=${p.avatar}`)
          .then(({ url }) => set({ avatars: { ...get().avatars, [p.id]: url } }))
          .catch(() => {}); // the drawn face stays
      }
    }
    return me;
  },
  signedOut: () => set({ phase: 'gate', me: { role: 'none' }, picked: null, panel: null, spot: null, seat: null, going: null, wide: false, riding: null, storey: 0, avatars: {} }),
}));

/** The year on the museum walls right now. */
export const yearNow = (s: State) => (s.storey > 0 ? yearOf(s.storey) : s.year);
export const isEditing = (me: Me) => !!me.editUntil && Date.parse(me.editUntil) > Date.now();

export async function boot(): Promise<void> {
  const { set, refresh } = useStore.getState();
  set({ phase: 'loading' });
  try {
    const { role } = await refresh();
    set({ phase: role === 'none' ? 'gate' : role === 'gate' ? 'choose' : 'world' });
  } catch {
    set({ phase: 'broken' });
  }
}

/** For answers that mean the session is over: go back to the password. */
export function leaveIfSignedOut(e: unknown): void {
  if (e instanceof ApiError && e.code === 'signed_out') useStore.getState().signedOut();
}

/** Keeps "who is here" fresh, and edit mode alive only while the person is really doing something. */
export function startHeartbeat(): () => void {
  let active = false;
  const mark = () => { active = true; };
  const events = ['pointerdown', 'keydown', 'touchstart'] as const;
  events.forEach((e) => addEventListener(e, mark, { passive: true }));
  const beat = async () => {
    const { phase, me, set, signedOut } = useStore.getState();
    if (phase !== 'world' || document.hidden) return;
    const was = active;
    active = false;
    try {
      const r = await api<Me>('alive', { active: was });
      if (r.role === 'none') return signedOut();
      const editUntil = r.editUntil ?? null;
      const faces = (m: Me) => m.profiles?.map((p) => p.avatar).join();
      const newFace = faces(r) !== faces(useStore.getState().me);
      set({ me: r, ...(me.editUntil && !editUntil && { panel: ['edit', 'control'].includes(useStore.getState().panel ?? '') ? null : useStore.getState().panel }) });
      if (newFace) await useStore.getState().refresh();
    } catch {
      active ||= was; // offline: try again on the next beat
    }
  };
  const timer = setInterval(beat, 45_000);
  document.addEventListener('visibilitychange', beat);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', beat);
    events.forEach((e) => removeEventListener(e, mark));
  };
}
