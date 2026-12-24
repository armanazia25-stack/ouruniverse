import { db, q } from './db.js';
import { Fail, type Ctx } from './http.js';
import { digest, newToken } from './secrets.js';

export type Profile = 'alia' | 'zangar';
export const PROFILES = ['alia', 'zangar'] as const;

export interface Session {
  id: string;
  kind: 'gate' | 'admin' | 'guest';
  profile_id: Profile | null;
  device_id: string | null;
  edit_until: string | null;
  last_seen_at: string;
  expires_at: string;
}
export type Admin = Session & { kind: 'admin'; profile_id: Profile };

const LIFE_S = { gate: 10 * 60, admin: 30 * 86400, guest: 7 * 86400 };
export const EDIT_MINUTES = 15;

function cookie(ctx: Ctx, value: string, maxAge: number): string {
  const local = /^(localhost|127\.0\.0\.1)$/.test(ctx.url.hostname);
  return `ou_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${local ? '' : '; Secure'}`;
}

export async function openSession(
  ctx: Ctx, kind: Session['kind'], device: string, profile: Profile | null = null,
): Promise<void> {
  const token = newToken();
  await q(db().from('sessions').insert({
    token_hash: digest(token), kind, profile_id: profile, device_id: device,
    expires_at: new Date(Date.now() + LIFE_S[kind] * 1000).toISOString(),
  }));
  ctx.setCookie(cookie(ctx, token, LIFE_S[kind]));
}

export async function closeSession(ctx: Ctx, s: Session | null): Promise<void> {
  if (s) await q(db().from('sessions').delete().eq('id', s.id));
  ctx.setCookie(cookie(ctx, '', 0));
}

export async function readSession(ctx: Ctx): Promise<Session | null> {
  const token = /(?:^|;\s*)ou_session=([\w-]{20,})/.exec(ctx.req.headers.get('cookie') ?? '')?.[1];
  if (!token) return null;
  const s = (await q(db().from('sessions').select('id,kind,profile_id,device_id,edit_until,last_seen_at,expires_at')
    .eq('token_hash', digest(token)).gt('expires_at', new Date().toISOString()).maybeSingle())) as Session | null;
  if (s && Date.now() - Date.parse(s.last_seen_at) > 30_000) {
    const now = new Date().toISOString();
    await q(db().from('sessions').update({ last_seen_at: now }).eq('id', s.id));
    if (s.profile_id) await q(db().from('profiles').update({ last_seen_at: now }).eq('id', s.profile_id));
  }
  return s;
}

export function needViewer(s: Session | null): Session {
  if (!s || s.kind === 'gate') throw new Fail(401, 'signed_out');
  return s;
}

export function needAdmin(s: Session | null): Admin {
  if (needViewer(s).kind !== 'admin') throw new Fail(403, 'not_allowed');
  return s as Admin;
}

export const isEditing = (s: Session) => !!s.edit_until && Date.parse(s.edit_until) > Date.now();

/** Every change goes through here: admin, edit mode on, and the 15 minute timer starts again. */
export async function needEditor(s: Session | null): Promise<Admin> {
  const a = needAdmin(s);
  if (!isEditing(a)) throw new Fail(403, 'edit_mode_off');
  a.edit_until = await setEditing(a, true);
  return a;
}

export async function setEditing(s: Session, on: boolean): Promise<string | null> {
  const until = on ? new Date(Date.now() + EDIT_MINUTES * 60_000).toISOString() : null;
  await q(db().from('sessions').update({ edit_until: until }).eq('id', s.id));
  return until;
}

// ---------- wrong password limits ----------
interface Limit { key: string; limit: number; windowS: number; lockS: number; shared?: boolean }

/** Counts the attempt, runs the check, and gives the attempt back when it was right. */
export async function guarded(limits: Limit[], check: () => Promise<boolean>): Promise<boolean> {
  for (const l of limits) {
    const wait = await q(db().rpc('begin_attempt', {
      p_key: l.key, p_limit: l.limit, p_window_s: l.windowS, p_lock_s: l.lockS,
    })) as number;
    if (wait > 0) throw new Fail(429, 'too_many_tries', { wait });
  }
  if (!(await check())) return false;
  for (const l of limits) await q(db().rpc('end_attempt', { p_key: l.key, p_clear: !l.shared }));
  return true;
}

export const limitsFor = (what: string, who: string, together = 100): Limit[] => [
  { key: `${what}:${digest(who).slice(0, 24)}`, limit: 5, windowS: 900, lockS: 300 },
  // Everyone together, so guessing from many addresses is slow too
  { key: `${what}:all`, limit: together, windowS: 3600, lockS: 900, shared: true },
];
