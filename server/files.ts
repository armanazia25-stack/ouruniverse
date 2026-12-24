import { randomUUID } from 'node:crypto';
import { needEditor, needViewer, type Admin, type Session } from './auth.js';
import { db, q } from './db.js';
import { Fail, object, text, uuid, type Ctx } from './http.js';
import { canSee, type Item } from './items.js';
import * as store from './storage.js';

interface FileRow {
  id: string; uploader: string; name: string; mime: string; size: number; storage_key: string;
  upload_id: string | null; status: 'uploading' | 'ready'; original_id: string | null; variant: string | null;
}

async function load(id: string): Promise<FileRow> {
  const f = (await q(db().from('files').select('*').eq('id', id).maybeSingle())) as FileRow | null;
  if (!f) throw new Fail(404, 'not_found');
  return f;
}

/** The original stays exactly as it was; lighter copies are separate files that point to it. */
export async function start(s: Session | null, ctx: Ctx) {
  const a = await needEditor(s);
  const name = text(ctx.body.name, 300).trim() || 'file';
  const mime = text(ctx.body.mime, 100).toLowerCase();
  const size = Number(ctx.body.size);
  if (!/^(image|video)\/[\w.+-]+$/.test(mime) || mime === 'image/svg+xml') throw new Fail(400, 'wrong_file_type');
  if (!Number.isInteger(size) || size < 1) throw new Fail(400, 'bad_request');
  if (size > store.MAX_FILE) throw new Fail(400, 'file_too_big');
  let original: FileRow | null = null;
  if (ctx.body.original) {
    original = await load(uuid(ctx.body.original));
    if (original.uploader !== a.profile_id || original.original_id) throw new Fail(404, 'not_found');
  }
  const id = randomUUID();
  const key = `${original ? 'copies' : 'originals'}/${a.profile_id}/${id}`;
  const upload_id = await store.startUpload(key, mime);
  await q(db().from('files').insert({
    id, uploader: a.profile_id, name, mime, size, storage_key: key, upload_id, meta: object(ctx.body.meta, 4000),
    original_id: original?.id ?? null, variant: original ? text(ctx.body.variant, 30) || 'preview' : null,
  }));
  return { id, partSize: store.PART_SIZE, parts: Math.ceil(size / store.PART_SIZE) };
}

async function loadUpload(a: Admin, id: unknown): Promise<FileRow & { upload_id: string }> {
  const f = await load(uuid(id));
  if (f.uploader !== a.profile_id) throw new Fail(404, 'not_found');
  if (f.status !== 'uploading' || !f.upload_id) throw new Fail(409, 'upload_finished');
  return f as FileRow & { upload_id: string };
}

/** Which parts have already arrived, so a broken upload goes on from there. */
export async function progress(s: Session | null, ctx: Ctx) {
  const f = await loadUpload(await needEditor(s), ctx.body.id);
  return { done: (await store.listParts(f.storage_key, f.upload_id)).map((p) => p.number) };
}

export async function sign(s: Session | null, ctx: Ctx) {
  const f = await loadUpload(await needEditor(s), ctx.body.id);
  const list = ctx.body.parts;
  const last = Math.ceil(f.size / store.PART_SIZE);
  if (!Array.isArray(list) || !list.length || list.length > 20
    || !list.every((n) => Number.isInteger(n) && n >= 1 && n <= last)) throw new Fail(400, 'bad_request');
  return { urls: await Promise.all(list.map((n: number) => store.signPart(f.storage_key, f.upload_id, n))) };
}

export async function finish(s: Session | null, ctx: Ctx) {
  const f = await loadUpload(await needEditor(s), ctx.body.id);
  const parts = await store.listParts(f.storage_key, f.upload_id);
  if (parts.reduce((n, p) => n + p.size, 0) !== f.size) throw new Fail(409, 'upload_not_finished');
  await store.finishUpload(f.storage_key, f.upload_id, parts);
  await q(db().from('files').update({ status: 'ready', upload_id: null }).eq('id', f.id));
  return { id: f.id };
}

export async function cancel(s: Session | null, ctx: Ctx) {
  const f = await loadUpload(await needEditor(s), ctx.body.id);
  await removeFiles([f.id]);
  return { ok: true };
}

async function mayRead(s: Session, f: FileRow): Promise<boolean> {
  if (s.kind === 'admin' && f.uploader === s.profile_id) return true;
  const id = f.original_id ?? f.id;
  const avatar = (await q(db().from('profiles').select('id').eq('avatar_file_id', id).limit(1))) as unknown[];
  if (avatar.length) return true;
  if (s.kind === 'gate') return false;
  const links = (await q(db().from('item_files').select('items(*, rooms(guest_visible,hidden,deleted_at))').eq('file_id', id))) as
    unknown as { items: Item }[];
  return links.some((l) => canSee(s, l.items));
}

export async function link(s: Session | null, ctx: Ctx) {
  // Between the password and the PIN only the two characters' photos can be opened
  const v = s?.kind === 'gate' ? s : needViewer(s);
  const f = await load(uuid(ctx.url.searchParams.get('id')));
  if (f.status !== 'ready' || !(await mayRead(v, f))) throw new Fail(404, 'not_found');
  return { url: await store.readLink(f.storage_key, f.name, ctx.url.searchParams.get('download') === '1'), mime: f.mime };
}

/** Removes files (with their copies) that no item and no character uses any more. */
export async function removeFiles(ids: string[]): Promise<void> {
  for (const id of new Set(ids)) {
    const used = [
      ...(await q(db().from('item_files').select('file_id').eq('file_id', id).limit(1))) as unknown[],
      ...(await q(db().from('profiles').select('id').eq('avatar_file_id', id).limit(1))) as unknown[],
    ];
    if (used.length) continue;
    const rows = (await q(db().from('files').select('*').or(`id.eq.${id},original_id.eq.${id}`))) as FileRow[];
    // Bytes first: if this fails, the row stays and the daily job can try again
    for (const f of rows) {
      if (f.status === 'uploading' && f.upload_id) await store.cancelUpload(f.storage_key, f.upload_id);
      else await store.removeObject(f.storage_key);
    }
    await q(db().from('files').delete().eq('id', id));
  }
}
