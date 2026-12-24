import { guarded, isEditing, limitsFor, needAdmin, needEditor, PROFILES, type Profile, type Session } from './auth.js';
import { db, q } from './db.js';
import { removeFiles } from './files.js';
import { bool, Fail, object, oneOf, text, uuid, type Ctx } from './http.js';
import { hashSecret, matches } from './secrets.js';
import { storageReady } from './storage.js';

export interface Settings { main_hash: string | null; edit_hash: string | null; guest_hash: string | null; guest_enabled: boolean }
export const settings = async () => (await q(db().from('settings').select('*').eq('id', 1).single())) as Settings;

/** Days are counted in Almaty time, like on the first site. */
export const today = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

function needRoom(s: Session | null) {
  const a = needAdmin(s);
  if (!isEditing(a)) throw new Fail(403, 'edit_mode_off');
  return a;
}

export async function state(s: Session | null) {
  needRoom(s);
  const [set, visits, items, rooms] = await Promise.all([
    settings(),
    q(db().rpc('visit_stats', { p_day: today() })),
    q(db().from('items').select('id,kind,title,owner').eq('guest_visible', true).is('deleted_at', null).order('updated_at', { ascending: false }).limit(500)),
    q(db().from('rooms').select('id,title,owner').eq('guest_visible', true).is('deleted_at', null).order('position')),
  ]);
  return {
    guest: { enabled: set.guest_enabled, hasPassword: !!set.guest_hash },
    visits, open: { items, rooms }, storageReady: storageReady(),
  };
}

export async function passwords(s: Session | null, ctx: Ctx) {
  const a = await needEditor(s);
  const which = oneOf(ctx.body.which, ['main', 'edit', 'guest']);
  const next = text(ctx.body.next, 100).trim();
  if (next.length < 6) throw new Fail(400, 'password_too_short');
  const set = await settings();
  const current = text(ctx.body.current, 100).trim();
  if (!(await guarded(limitsFor('edit', a.profile_id), () => matches(current, set.edit_hash)))) throw new Fail(403, 'wrong_password');
  // The three passwords open different doors, so they must differ
  for (const other of (['main', 'edit', 'guest'] as const).filter((w) => w !== which)) {
    if (await matches(next, set[`${other}_hash`])) throw new Fail(400, 'password_in_use');
  }
  await q(db().from('settings').update({ [`${which}_hash`]: await hashSecret(next), updated_at: new Date().toISOString() }).eq('id', 1));
  const sessions = db().from('sessions').delete();
  if (which === 'guest') await q(sessions.eq('kind', 'guest'));
  if (which === 'main') await q(sessions.in('kind', ['gate', 'admin']).neq('id', a.id));
  if (which === 'edit') await q(db().from('sessions').update({ edit_until: null }).neq('id', a.id).not('edit_until', 'is', null));
  return { ok: true };
}

export async function guests(s: Session | null, ctx: Ctx) {
  await needEditor(s);
  const enabled = bool(ctx.body.enabled);
  if (enabled && !(await settings()).guest_hash) throw new Fail(409, 'guest_password_missing');
  await q(db().from('settings').update({ guest_enabled: enabled, updated_at: new Date().toISOString() }).eq('id', 1));
  if (!enabled) await q(db().from('sessions').delete().eq('kind', 'guest'));
  return { ok: true };
}

/** Closes one item or room for guests from the control room. */
export async function closeForGuests(s: Session | null, ctx: Ctx) {
  await needEditor(s);
  const table = oneOf(ctx.body.table, ['items', 'rooms']);
  await q(db().from(table).update({ guest_visible: false }).eq('id', uuid(ctx.body.id)));
  return { ok: true };
}

const COLOR = /^#[0-9a-f]{6}$/i;
export async function character(s: Session | null, ctx: Ctx) {
  const a = await needEditor(s);
  const id = oneOf(ctx.body.id, PROFILES);
  const change: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ('name' in ctx.body) {
    change.name = text(ctx.body.name, 40).trim();
    if (!change.name) throw new Fail(400, 'name_missing');
  }
  if ('look' in ctx.body) {
    const look = object(ctx.body.look, 1000);
    if (!Object.entries(look).every(([k, v]) => ['hair', 'skin', 'top', 'bottom'].includes(k) && COLOR.test(String(v)))) {
      throw new Fail(400, 'bad_request');
    }
    change.look = look;
  }
  let old: string | null = null;
  if ('avatar' in ctx.body) {
    const before = (await q(db().from('profiles').select('avatar_file_id').eq('id', id).single())) as { avatar_file_id: string | null };
    old = before.avatar_file_id;
    if (ctx.body.avatar !== null) {
      const f = (await q(db().from('files').select('id,uploader,status,mime').eq('id', uuid(ctx.body.avatar)).maybeSingle())) as
        { id: string; uploader: Profile; status: string; mime: string } | null;
      if (!f || f.uploader !== a.profile_id || f.status !== 'ready' || !f.mime.startsWith('image/')) throw new Fail(404, 'not_found');
      change.avatar_file_id = f.id;
    } else change.avatar_file_id = null;
  }
  await q(db().from('profiles').update(change).eq('id', id));
  if (old && old !== change.avatar_file_id) await removeFiles([old]);
  return { ok: true };
}
