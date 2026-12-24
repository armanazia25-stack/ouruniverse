import { create } from 'zustand';
import { api } from './api';
import { language } from './i18n';

/** One day in the museum. */
export interface Day { id: string; version: number; title: string; body: string; happened_on: string; guest_visible?: boolean; data: { photo?: string; preview?: string } }

export const useDays = create<{ list: Day[] }>(() => ({ list: [] }));

export async function loadDays(): Promise<void> {
  const list: Day[] = [];
  for (let from: number | null = 0; from !== null;) {
    const page: { items: (Day & { category: string; happened_on: string | null })[]; next: number | null } = await api(`items?kind=memory&from=${from}`);
    for (const i of page.items) if (i.category === 'date' && i.happened_on) list.push(i);
    from = page.next;
  }
  useDays.setState({ list: list.sort((a, b) => a.happened_on.localeCompare(b.happened_on)) });
}

export const daysOf = (list: Day[], year: number) => list.filter((d) => d.happened_on.startsWith(`${year}-`));

const MONTHS = {
  kk: ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
export function dayName(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[language()][m! - 1]}`;
}

const links = new Map<string, Promise<ImageBitmap>>();
/** The photo, made small enough for a frame; the original stays untouched in storage. */
export function photo(file: string): Promise<ImageBitmap> {
  let p = links.get(file);
  if (!p) {
    p = (async () => {
      const { url } = await api<{ url: string }>(`files/link?id=${file}`), full = await createImageBitmap(await (await fetch(url)).blob());
      const k = Math.min(1, 900 / Math.max(full.width, full.height)), less = await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: 'high' });
      full.close(); return less;
    })();
    p.catch(() => links.delete(file));
    links.set(file, p);
  }
  return p;
}
