import { create } from 'zustand';
import { api } from './api';
import { hush } from './music';

/** A film in the cinema. The file itself is the original, played straight from storage. */
export interface Film { id: string; version: number; title: string; guest_visible?: boolean; data: { file: string } }

interface Show { list: Film[]; playing: Film | null; going: boolean; waiting: boolean; at: number; long: number; volume: number; trouble: boolean }
export const useFilm = create<Show>(() => ({ list: [], playing: null, going: false, waiting: false, at: 0, long: 0, volume: 0.8, trouble: false }));

export async function loadFilms(): Promise<void> {
  const list: Film[] = [];
  for (let from: number | null = 0; from !== null;) {
    const page: { items: Film[]; next: number | null } = await api(`items?kind=video&from=${from}`);
    list.push(...page.items.filter((i) => i.data.file)); from = page.next;
  }
  useFilm.setState({ list });
}

let video: HTMLVideoElement | null = null;
/** The one video element whose picture goes onto the screen. */
export function projector(): HTMLVideoElement {
  if (video) return video;
  const v = document.createElement('video'), set = useFilm.setState;
  v.crossOrigin = 'anonymous'; v.playsInline = true; v.preload = 'auto';
  v.ontimeupdate = () => { if (Math.abs(v.currentTime - useFilm.getState().at) > 0.24) set({ at: v.currentTime }); };
  v.ondurationchange = () => set({ long: Number.isFinite(v.duration) ? v.duration : 0 });
  v.onplay = () => { set({ going: true }); hush(true); };
  v.onpause = () => { set({ going: false }); hush(false); };
  v.onwaiting = () => set({ waiting: true }); v.onplaying = v.oncanplay = () => set({ waiting: false });
  v.onerror = () => { if (useFilm.getState().playing) again(); };
  return (video = v);
}

let tries = 0;
async function open(from: number): Promise<void> {
  const v = projector(), film = useFilm.getState().playing;
  if (!film) return;
  const { url } = await api<{ url: string }>(`files/link?id=${film.data.file}`);
  if (useFilm.getState().playing?.id !== film.id) return;
  v.src = url; v.volume = useFilm.getState().volume; if (from) v.currentTime = from;
  await v.play().catch(() => useFilm.setState({ going: false })); // some phones want one more touch: the play button is there
}
/** Links live a few hours; when one runs out, the film goes on from the same place with a new one. */
function again(): void {
  if (++tries > 2) { useFilm.setState({ trouble: true, waiting: false, going: false }); hush(false); return; }
  open(useFilm.getState().at).catch(() => useFilm.setState({ trouble: true, waiting: false }));
}

export function show(film: Film): void {
  tries = 0; projector();
  useFilm.setState({ playing: film, at: 0, long: 0, trouble: false, waiting: true });
  open(0).catch(() => useFilm.setState({ trouble: true, waiting: false }));
}
export function toggle(): void { const v = projector(); if (v.paused) { tries = 0; v.play().catch(() => {}); } else v.pause(); }
export function seek(to: number): void { projector().currentTime = to; useFilm.setState({ at: to }); }
export function loud(volume: number): void { projector().volume = volume; useFilm.setState({ volume }); }
export function stopFilm(): void {
  useFilm.setState({ playing: null, going: false, waiting: false, at: 0, long: 0, trouble: false });
  if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
  hush(false);
}
