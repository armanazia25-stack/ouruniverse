import * as admin from './admin.js';
import {
  closeSession, guarded, isEditing, limitsFor, needAdmin, needEditor, openSession, PROFILES, readSession, setEditing,
  type Profile, type Session,
} from './auth.js';
import { daily } from './daily.js';
import { db, q } from './db.js';
import * as files from './files.js';
import { Fail, json, oneOf, text, uuid, type Ctx } from './http.js';
import * as items from './items.js';
import { hashSecret, matches } from './secrets.js';

type Route = (s: Session | null, ctx: Ctx) => Promise<unknown>;

async function me(s: Session | null) {
  if (!s) return { role: 'none' };
  const rows = (await q(db().from('profiles').select('id,name,look,avatar_file_id,pin_hash,last_seen_at').order('id'))) as {
    id: Profile; name: string; look: object; avatar_file_id: string | null; pin_hash: string | null; last_seen_at: string | null;
  }[];
  const guest = s.kind === 'guest';
  return {
    ...(s.kind === 'gate' && { guestsOpen: (await admin.settings()).guest_enabled }),
    role: s.kind,
    profile: s.profile_id,
    editUntil: isEditing(s) ? s.edit_until : null,
    profiles: rows.map((p) => ({
      id: p.id, name: p.name, look: p.look, avatar: p.avatar_file_id,
      ...(!guest && { hasPin: !!p.pin_hash }),
      ...(s.kind === 'admin' && { lastSeen: p.last_seen_at }),
    })),
  };
}

const login: Route = async (_s, ctx) => {
  const password = text(ctx.body.password, 100).trim();
  const device = uuid(ctx.body.device);
  const set = await admin.settings();
  if (!set.main_hash) throw new Fail(503, 'not_set_up');
  let kind: 'gate' | 'guest' | null = null;
  await guarded(limitsFor('login', ctx.ip), async () => {
    const [main, guest] = await Promise.all([
      matches(password, set.main_hash), set.guest_enabled ? matches(password, set.guest_hash) : false,
    ]);
    kind = main ? 'gate' : guest ? 'guest' : null;
    return !!kind;
  });
  if (!kind) throw new Fail(403, 'wrong_password');
  await openSession(ctx, kind, device);
  if (kind === 'guest') await q(db().rpc('mark_visit', { p_day: admin.today(), p_device: device }));
  return { role: kind };
};

const pinOf = (v: unknown) => {
  const pin = text(v, 8);
  if (!/^\d{4,8}$/.test(pin)) throw new Fail(400, 'pin_format');
  return pin;
};

/** Second step: the character and its own PIN. The first time, the PIN is created here. */
const enter: Route = async (s, ctx) => {
  if (!s || s.kind !== 'gate') throw new Fail(401, 'signed_out');
  const id = oneOf(ctx.body.profile, PROFILES);
  const pin = pinOf(ctx.body.pin);
  const p = (await q(db().from('profiles').select('pin_hash').eq('id', id).single())) as { pin_hash: string | null };
  if (!p.pin_hash) {
    if (ctx.body.create !== true) throw new Fail(409, 'pin_missing');
    const set = (await q(db().from('profiles').update({ pin_hash: await hashSecret(pin) })
      .eq('id', id).is('pin_hash', null).select('id'))) as unknown[];
    if (!set.length) throw new Fail(409, 'pin_exists');
  } else if (!(await guarded(limitsFor(`pin:${id}`, ctx.ip, 20), () => matches(pin, p.pin_hash)))) {
    throw new Fail(403, 'wrong_pin');
  }
  await q(db().from('sessions').delete().eq('id', s.id));
  await openSession(ctx, 'admin', s.device_id ?? '', id);
  await q(db().from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', id));
  return { role: 'admin', profile: id };
};

/** After the first password anyone may come in as a guest, as long as guest mode is on. No PIN is needed. */
const asGuest: Route = async (s, ctx) => {
  if (!s || s.kind !== 'gate') throw new Fail(401, 'signed_out');
  if (!(await admin.settings()).guest_enabled) throw new Fail(403, 'guests_closed');
  const device = s.device_id ?? uuid(ctx.body.device);
  await q(db().from('sessions').delete().eq('id', s.id));
  await openSession(ctx, 'guest', device);
  await q(db().rpc('mark_visit', { p_day: admin.today(), p_device: device }));
  return { role: 'guest' };
};

const changePin: Route = async (s, ctx) => {
  const a = needAdmin(s);
  const next = pinOf(ctx.body.next);
  const p = (await q(db().from('profiles').select('pin_hash').eq('id', a.profile_id).single())) as { pin_hash: string | null };
  const right = await guarded(limitsFor(`pin:${a.profile_id}`, ctx.ip, 20), () => matches(text(ctx.body.current, 8), p.pin_hash));
  if (!right) throw new Fail(403, 'wrong_pin');
  await q(db().from('profiles').update({ pin_hash: await hashSecret(next) }).eq('id', a.profile_id));
  await q(db().from('sessions').delete().eq('profile_id', a.profile_id).neq('id', a.id));
  return { ok: true };
};

/** The same password switches edit mode on, and off again. */
const edit: Route = async (s, ctx) => {
  const a = needAdmin(s);
  const set = await admin.settings();
  const right = await guarded(limitsFor('edit', a.profile_id), () => matches(text(ctx.body.password, 100).trim(), set.edit_hash));
  if (!right) throw new Fail(403, 'wrong_password');
  return { editUntil: await setEditing(a, !isEditing(a)) };
};

const alive: Route = async (s, ctx) => {
  if (!s) return { role: 'none' };
  if (s.kind === 'guest' && s.device_id) await q(db().rpc('mark_visit', { p_day: admin.today(), p_device: s.device_id }));
  // `active` means the person really moved or typed; an open but idle tab lets edit mode run out
  if (s.kind === 'admin' && isEditing(s) && ctx.body.active === true) s.edit_until = await setEditing(s, true);
  return me(s);
};

const routes: Record<string, Route> = {
  'GET me': me,
  'POST login': login,
  'POST enter': enter,
  'POST guest': asGuest,
  'POST logout': async (s, ctx) => (await closeSession(ctx, s), { role: 'none' }),
  'POST pin': changePin,
  'POST edit': edit,
  'POST edit/off': async (s) => (await setEditing(needAdmin(s), false), { editUntil: null }),
  'POST alive': alive,
  'GET items': items.list,
  'POST items/save': items.save,
  'POST items/attach': items.attach,
  'POST items/trash': items.trash,
  'GET trash': items.trashList,
  'POST trash/restore': items.restore,
  'POST trash/purge': items.purge,
  'GET files/link': files.link,
  'POST files/start': files.start,
  'POST files/progress': files.progress,
  'POST files/sign': files.sign,
  'POST files/finish': files.finish,
  'POST files/cancel': files.cancel,
  'GET admin': admin.state,
  'POST admin/passwords': admin.passwords,
  'POST admin/guests': admin.guests,
  'POST admin/close': admin.closeForGuests,
  'POST admin/character': async (s, ctx) => (await admin.character(s, ctx), me(await needEditor(s))),
  'GET cron/daily': (_s, ctx) => daily(ctx),
};

export async function handle(req: Request): Promise<Response> {
  const headers = new Headers();
  try {
    const url = new URL(req.url);
    const path = (url.searchParams.get('p') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+|\/+$/g, '');
    const route = Object.hasOwn(routes, `${req.method} ${path}`) ? routes[`${req.method} ${path}`] : undefined;
    if (!route) throw new Fail(404, 'not_found');

    let body: Record<string, unknown> = {};
    if (req.method === 'POST') {
      // Another site cannot add this header without permission, so it cannot act in our name
      if (req.headers.get('x-our-universe') !== '1') throw new Fail(403, 'not_allowed');
      const raw = await req.text();
      if (raw.length > 1_000_000) throw new Fail(413, 'too_long');
      try { body = JSON.parse(raw || '{}'); } catch { throw new Fail(400, 'bad_request'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Fail(400, 'bad_request');
    }
    const ip = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const ctx: Ctx = { req, url, ip, body, setCookie: (v) => headers.set('set-cookie', v) };
    const session = path === 'cron/daily' ? null : await readSession(ctx);
    return json(await route(session, ctx), 200, headers);
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code, ...e.extra }, e.status, headers);
    console.error(e);
    return json({ error: 'server_error' }, 500, headers);
  }
}
