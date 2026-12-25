import { needAdmin, needEditor, needViewer, type Admin, type Profile, type Session } from './auth.js';
import { db, q } from './db.js';
import { removeFiles } from './files.js';
import { bool, Fail, object, oneOf, text, uuid, type Ctx } from './http.js';

export const KINDS = ['memory', 'neuron', 'dream', 'book', 'photo', 'video'] as const;
export const TRASH_DAYS = 30;

export interface Item {
  id: string; kind: (typeof KINDS)[number]; owner: Profile | 'shared'; author: Profile; room_id: string | null;
  title: string; body: string; data: Record<string, unknown>; category: string; status: string | null;
  happened_on: string | null; important: boolean; partner_visible: boolean; guest_visible: boolean;
  version: number; created_at: string; updated_at: string; deleted_at: string | null; deleted_by: Profile | null;
}
type Room = { guest_visible: boolean; hidden: boolean; deleted_at: string | null } | null;

// ---------- who may do what ----------
export function canSee(s: Session, i: Item & { rooms?: Room }): boolean {
  if (i.deleted_at) return false;
  if (s.kind === 'guest') {
    const r = i.rooms;
    return i.guest_visible && i.kind !== 'book' && (!i.room_id || (!!r && r.guest_visible && !r.hidden && !r.deleted_at));
  }
  return i.kind !== 'book' || i.owner === s.profile_id || i.partner_visible;
}
const canChange = (s: Admin, i: Item) => i.owner === 'shared' || i.owner === s.profile_id;
const canPurge = (s: Admin, i: Item) => (i.owner === 'shared' ? i.author : i.owner) === s.profile_id;

/** Dreams and thoughts are written whenever they come: being signed in is enough. Everything else needs edit mode. */
const editorFor = async (s: Session | null, kind: Item['kind']): Promise<Admin> => (kind === 'dream' ? needAdmin(s) : needEditor(s));

async function load(id: string): Promise<Item> {
  const i = (await q(db().from('items').select('*').eq('id', id).maybeSingle())) as Item | null;
  if (!i) throw new Fail(404, 'not_found');
  return i;
}

/** The item, if this person may change it. Someone else's closed page looks as if it did not exist. */
async function loadForChange(s: Admin, id: string): Promise<Item> {
  const i = await load(id);
  if (!canChange(s, i)) throw canSee(s, i) ? new Fail(403, 'not_yours') : new Fail(404, 'not_found');
  return i;
}

/** Guests get only what a visitor needs. */
function forViewer(s: Session, i: Item & { rooms?: Room }) {
  const { rooms: _room, ...item } = i;
  if (s.kind !== 'guest') return item;
  const { id, kind, owner, author, room_id, title, body, data, category, status, happened_on, created_at } = item;
  return { id, kind, owner, author, room_id, title, body, data, category, status, happened_on, created_at };
}

// ---------- requests ----------
export async function list(s: Session | null, ctx: Ctx) {
  const v = needViewer(s);
  const p = ctx.url.searchParams;
  let query = db().from('items').select('*, rooms(guest_visible,hidden,deleted_at)').is('deleted_at', null);
  if (v.kind === 'guest') query = query.eq('guest_visible', true);
  if (p.get('kind')) query = query.eq('kind', oneOf(p.get('kind'), KINDS));
  if (p.get('owner')) query = query.eq('owner', oneOf(p.get('owner'), ['alia', 'zangar', 'shared']));
  if (p.get('room')) query = query.eq('room_id', uuid(p.get('room')));
  const from = Math.max(0, Number(p.get('from')) || 0);
  const rows = (await q(query.order('created_at', { ascending: false }).order('id').range(from, from + 199))) as Item[];
  return { items: rows.filter((i) => canSee(v, i)).map((i) => forViewer(v, i)), next: rows.length === 200 ? from + 200 : null };
}

function fields(b: Record<string, unknown>, kind: Item['kind']): Partial<Item> {
  const f: Partial<Item> = {};
  if ('title' in b) f.title = text(b.title, 300);
  if ('body' in b) f.body = text(b.body, 200_000);
  if ('data' in b) f.data = object(b.data);
  if ('category' in b) f.category = text(b.category, 100);
  if ('room_id' in b) f.room_id = b.room_id === null ? null : uuid(b.room_id);
  if ('status' in b) f.status = b.status === null ? null : oneOf(b.status, ['dream', 'doing', 'done']);
  if ('important' in b) f.important = bool(b.important);
  if ('happened_on' in b) {
    if (b.happened_on !== null && !(typeof b.happened_on === 'string' && /^\d{4}-\d\d-\d\d$/.test(b.happened_on)
      && !Number.isNaN(Date.parse(b.happened_on)))) throw new Fail(400, 'bad_request');
    f.happened_on = b.happened_on as string | null;
  }
  if ('partner_visible' in b) f.partner_visible = bool(b.partner_visible);
  if ('guest_visible' in b) {
    f.guest_visible = bool(b.guest_visible);
    if (f.guest_visible && kind === 'book') throw new Fail(400, 'books_stay_closed');
  }
  return f;
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => same((a as never)[k], (b as never)[k]));
};

/**
 * Creates (version 0) or changes an item. The page picks the id, so sending the same thing twice
 * after a lost connection never makes a copy. If someone saved in between, nothing is overwritten:
 * the answer is 409 with the current version.
 */
export async function save(s: Session | null, ctx: Ctx) {
  const a = needAdmin(s);
  const b = ctx.body;
  const id = uuid(b.id);
  const version = Number(b.version);
  if (!Number.isInteger(version) || version < 0) throw new Fail(400, 'bad_request');

  if (version === 0) {
    const kind = oneOf(b.kind, KINDS);
    await editorFor(s, b.guest_visible === true ? 'memory' : kind);
    const owner = oneOf(b.owner, ['alia', 'zangar', 'shared']);
    if (owner !== 'shared' && owner !== a.profile_id) throw new Fail(403, 'not_yours');
    if (kind === 'book' && owner === 'shared') throw new Fail(400, 'bad_request');
    const row = { id, kind, owner, author: a.profile_id, ...fields(b, kind) };
    const made = (await q(db().from('items').upsert(row, { onConflict: 'id', ignoreDuplicates: true }).select())) as Item[];
    if (made[0]) return { item: made[0] };
  }

  const now = await loadForChange(a, id);
  await editorFor(s, b.guest_visible === true ? 'memory' : now.kind);
  const f = fields(b, now.kind);
  if (version > 0 && !now.deleted_at) {
    const done = (await q(db().from('items')
      .update({ ...f, version: version + 1, updated_at: new Date().toISOString() })
      .eq('id', id).eq('version', version).is('deleted_at', null).select())) as Item[];
    if (done[0]) return { item: done[0] };
  }
  const current = await load(id);
  if (!current.deleted_at && Object.entries(f).every(([k, v]) => same(v, current[k as keyof Item]))) return { item: current };
  throw new Fail(409, current.deleted_at ? 'in_trash' : 'conflict', { current });
}

export async function attach(s: Session | null, ctx: Ctx) {
  const a = await needEditor(s);
  const item = await loadForChange(a, uuid(ctx.body.item));
  if (item.deleted_at) throw new Fail(409, 'in_trash');
  const file = (await q(db().from('files').select('id,uploader,status').eq('id', uuid(ctx.body.file)).maybeSingle())) as
    { id: string; uploader: string; status: string } | null;
  if (!file || file.uploader !== a.profile_id) throw new Fail(404, 'not_found');
  if (file.status !== 'ready') throw new Fail(409, 'upload_not_finished');
  await q(db().from('item_files').upsert({
    item_id: item.id, file_id: file.id, role: oneOf(ctx.body.role ?? 'media', ['media', 'cover']),
    position: Math.max(0, Math.trunc(Number(ctx.body.position) || 0)),
  }));
  return { ok: true };
}

// ---------- trash ----------
export async function trash(s: Session | null, ctx: Ctx) {
  const a = needAdmin(s);
  const item = await loadForChange(a, uuid(ctx.body.id));
  await editorFor(s, item.kind);
  await q(db().from('items').update({
    deleted_at: new Date().toISOString(), deleted_by: a.profile_id, version: item.version + 1,
  }).eq('id', item.id).is('deleted_at', null));
  return { ok: true };
}

export async function trashList(s: Session | null) {
  const a = needAdmin(s);
  const rows = (await q(db().from('items').select('*').not('deleted_at', 'is', null)
    .in('owner', ['shared', a.profile_id]).order('deleted_at', { ascending: false }).limit(500))) as Item[];
  return {
    items: rows.map((i) => ({
      id: i.id, kind: i.kind, title: i.title, author: i.author, owner: i.owner, deleted_at: i.deleted_at,
      deleted_by: i.deleted_by, can_purge: canPurge(a, i),
      gone_at: new Date(Date.parse(i.deleted_at!) + TRASH_DAYS * 86400_000).toISOString(),
    })),
  };
}

export async function restore(s: Session | null, ctx: Ctx) {
  const a = needAdmin(s);
  const item = await loadForChange(a, uuid(ctx.body.id));
  await editorFor(s, item.kind);
  const [back] = (await q(db().from('items').update({ deleted_at: null, deleted_by: null, version: item.version + 1 })
    .eq('id', item.id).not('deleted_at', 'is', null).select())) as Item[];
  return { item: back ?? item };
}

export async function purge(s: Session | null, ctx: Ctx) {
  const a = await needEditor(s);
  const item = await loadForChange(a, uuid(ctx.body.id));
  if (!item.deleted_at) throw new Fail(409, 'not_in_trash');
  if (!canPurge(a, item)) throw new Fail(403, 'only_author');
  await purgeItem(item.id);
  return { ok: true };
}

/** Deletes a trashed item for good, with the files nothing else uses. */
export async function purgeItem(id: string): Promise<void> {
  const links = (await q(db().from('item_files').select('file_id').eq('item_id', id))) as { file_id: string }[];
  // Only if it is still in the trash: it may have been restored a moment ago
  const gone = (await q(db().from('items').delete().eq('id', id).not('deleted_at', 'is', null).select('id'))) as unknown[];
  if (gone.length) await removeFiles(links.map((l) => l.file_id));
}
