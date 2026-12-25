import { create } from 'zustand';
import { api, type ProfileId } from './api';

/** A page on the wall of the dream room: a dream, or a thought. */
export interface Page { id: string; version: number; title: string; body: string; category: string; status: 'dream' | 'doing' | 'done' | null; author: ProfileId; created_at: string }

export const useDreams = create<{ list: Page[] }>(() => ({ list: [] }));

export async function loadDreams(): Promise<void> {
  const list: Page[] = [];
  for (let from: number | null = 0; from !== null;) {
    const page: { items: Page[]; next: number | null } = await api(`items?kind=dream&from=${from}`);
    list.push(...page.items); from = page.next;
  }
  useDreams.setState({ list });
}

export const thoughts = (list: Page[]) => list.filter((p) => p.category === 'thought');
export const dreams = (list: Page[]) => list.filter((p) => p.category !== 'thought');
