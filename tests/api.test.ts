import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { handle } from '../server/app.js';
import { hashSecret } from '../server/secrets.js';
import { sql, supabaseProxy, useStack } from './setup.js';

useStack(54332);
const proxy = supabaseProxy(54332);
const MAIN = 'main-password', EDIT = 'edit-password', GUEST = 'guest-password';

class Browser {
  cookie = '';
  device = randomUUID();
  constructor(public ip = `10.0.0.${Math.floor(Math.random() * 1e9)}`) {}
  async call(method: string, path: string, body?: object, headers: Record<string, string> = {}) {
    const res = await handle(new Request(`https://our.test/api/${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { cookie: this.cookie, 'x-real-ip': this.ip, 'x-our-universe': '1', ...headers },
    }));
    const set = res.headers.get('set-cookie');
    if (set) { this.cookie = set.split(';')[0]!; assert.match(set, /HttpOnly; SameSite=Lax.*Secure/); }
    return { status: res.status, ...(await res.json() as Record<string, any>) } as Record<string, any> & { status: number };
  }
  post(path: string, body: object = {}) { return this.call('POST', path, body); }
  get(path: string) { return this.call('GET', path); }
  login(password: string) { return this.post('login', { password, device: this.device }); }
}

async function admin(profile: 'alia' | 'zangar', editing = true) {
  const b = new Browser();
  assert.equal((await b.login(MAIN)).role, 'gate');
  const pin = profile === 'alia' ? '1111' : '2222';
  let r = await b.post('enter', { profile, pin });
  if (r.error === 'pin_missing') r = await b.post('enter', { profile, pin, create: true });
  assert.equal(r.role, 'admin');
  if (editing) assert.ok((await b.post('edit', { password: EDIT })).editUntil);
  return b;
}
async function guest() { const b = new Browser(); assert.equal((await b.login(GUEST)).role, 'guest'); return b; }
const make = (b: Browser, f: object) => b.post('items/save', { id: randomUUID(), version: 0, kind: 'memory', owner: 'shared', title: 't', ...f });

let alia: Browser, zangar: Browser;
before(async () => {
  for (const b of ['media', 'backup']) await fetch(`http://localhost:54331/${b}`, { method: 'PUT' });
  sql(`update settings set main_hash='${await hashSecret(MAIN)}', edit_hash='${await hashSecret(EDIT)}'`);
  alia = await admin('alia'); zangar = await admin('zangar');
});
after(() => { proxy.close(); proxy.closeAllConnections(); });

test('signed out: everything is closed', async () => {
  const b = new Browser();
  assert.equal((await b.get('me')).role, 'none');
  for (const p of ['items', 'trash', 'admin', `files/link?id=${randomUUID()}`]) assert.equal((await b.get(p)).status, 401, p);
  assert.equal((await b.post('enter', { profile: 'alia', pin: '1111' })).status, 401);
  assert.equal((await b.call('POST', 'login', { password: MAIN, device: b.device }, { 'x-our-universe': '' })).status, 403);
  assert.equal((await b.get('constructor')).status, 404);
});

test('the shared password alone does not open the world', async () => {
  const b = new Browser();
  await b.login(MAIN);
  assert.equal((await b.get('items')).status, 401);
  assert.equal((await b.post('enter', { profile: 'alia', pin: '9999' })).error, 'wrong_pin');
  assert.equal((await b.post('enter', { profile: 'alia', pin: '9999', create: true })).error, 'wrong_pin');
});

test('wrong passwords lock the door, also when sent all at once', async () => {
  const b = new Browser();
  const all = await Promise.all(Array.from({ length: 12 }, () => b.login('nope')));
  assert.equal(all.filter((r) => r.status === 403).length, 5);
  assert.equal(all.filter((r) => r.status === 429).length, 7);
  const right = await b.login(MAIN);
  assert.equal(right.status, 429); assert.ok(right.wait > 200);
  assert.equal((await new Browser().login(MAIN)).role, 'gate');
});

test('edit mode: needed for changes, same password turns it off, runs out', async () => {
  const b = await admin('zangar', false);
  assert.equal((await make(b, {})).error, 'edit_mode_off');
  assert.equal((await b.get('admin')).error, 'edit_mode_off');
  assert.equal((await b.post('edit', { password: 'nope' })).error, 'wrong_password');
  assert.ok((await b.post('edit', { password: EDIT })).editUntil);
  assert.equal((await make(b, {})).status, 200);
  assert.equal((await b.post('edit', { password: EDIT })).editUntil, null);
  assert.equal((await make(b, {})).error, 'edit_mode_off');
  await b.post('edit', { password: EDIT });
  sql(`update sessions set edit_until = now() - interval '1 second' where device_id='${b.device}'`);
  assert.equal((await make(b, {})).error, 'edit_mode_off');
  assert.equal((await b.post('alive', { active: true })).editUntil, null);
});

test('each person changes only their own things; closed book pages stay invisible', async () => {
  const mine = (await make(alia, { owner: 'alia', title: 'brain' })).item;
  assert.equal((await make(zangar, { owner: 'alia' })).error, 'not_yours');
  assert.equal((await zangar.post('items/save', { id: mine.id, version: 1, title: 'x' })).error, 'not_yours');
  assert.equal((await zangar.post('items/trash', { id: mine.id })).error, 'not_yours');
  assert.ok((await zangar.get('items?owner=alia')).items.some((i: any) => i.id === mine.id));

  const page = (await make(alia, { kind: 'book', owner: 'alia', title: 'secret' })).item;
  assert.ok(!(await zangar.get('items?kind=book')).items.some((i: any) => i.id === page.id));
  assert.equal((await zangar.post('items/save', { id: page.id, version: 1, title: 'x' })).status, 404);
  const taken = await zangar.post('items/save', { id: page.id, version: 0, kind: 'book', owner: 'zangar' });
  assert.equal(taken.status, 404); assert.ok(!JSON.stringify(taken).includes('secret'));
  await alia.post('items/save', { id: page.id, version: 1, partner_visible: true });
  assert.ok((await zangar.get('items?kind=book')).items.some((i: any) => i.id === page.id));
  assert.equal((await alia.post('items/save', { id: page.id, version: 2, guest_visible: true })).error, 'books_stay_closed');
});

test('two people saving the same thing: nothing is lost', async () => {
  const id = randomUUID();
  const first = await make(alia, { id, title: 'one' });
  assert.equal((await make(alia, { id, title: 'one' })).item.id, first.item.id, 'sent twice, made once');
  const both = await Promise.all([alia, zangar].map((b, n) => b.post('items/save', { id, version: 1, title: `v${n}` })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const lost = both.find((r) => r.status === 409)!, won = both.find((r) => r.status === 200)!;
  assert.equal(lost.current.title, won.item.title);
  assert.equal((await alia.post('items/save', { id, version: 1, title: won.item.title })).status, 200, 'a repeated save is not a conflict');
});

test('trash: back again, only the author deletes for good, 30 days', async () => {
  const id = (await make(alia, { title: 'gift' })).item.id;
  assert.equal((await zangar.post('trash/purge', { id })).error, 'not_in_trash');
  await zangar.post('items/trash', { id });
  assert.ok(!(await alia.get('items')).items.some((i: any) => i.id === id));
  assert.equal((await alia.post('items/save', { id, version: 2, title: 'x' })).error, 'in_trash');
  const row = (await zangar.get('trash')).items.find((i: any) => i.id === id);
  assert.equal(row.deleted_by, 'zangar'); assert.equal(row.can_purge, false);
  assert.equal((await zangar.post('trash/purge', { id })).error, 'only_author');
  assert.equal((await zangar.post('trash/restore', { id })).item.deleted_at, null);
  await alia.post('items/trash', { id });
  assert.equal((await alia.post('trash/purge', { id })).ok, true);
  assert.equal(sql(`select count(*) from items where id='${id}'`), '0');
  const book = (await make(alia, { kind: 'book', owner: 'alia' })).item.id;
  await alia.post('items/trash', { id: book });
  assert.ok(!(await zangar.get('trash')).items.some((i: any) => i.id === book));
});

async function upload(b: Browser, bytes: Uint8Array, extra: object = {}) {
  const s = await b.post('files/start', { name: 'фото.jpg', mime: 'image/jpeg', size: bytes.length, ...extra });
  assert.equal(s.status, 200, JSON.stringify(s));
  for (let n = 1; n <= s.parts; n++) {
    const { urls } = await b.post('files/sign', { id: s.id, parts: [n] });
    const r = await fetch(urls[0], { method: 'PUT', body: bytes.slice((n - 1) * s.partSize, n * s.partSize) });
    assert.equal(r.status, 200);
    if (n === 1 && s.parts > 1) {
      assert.equal((await b.post('files/finish', { id: s.id })).error, 'upload_not_finished');
      assert.deepEqual((await b.post('files/progress', { id: s.id })).done, [1]);
    }
  }
  assert.equal((await b.post('files/finish', { id: s.id })).id, s.id);
  return s.id as string;
}

test('files: arrive unchanged, and follow the rights of what they belong to', async () => {
  const bytes = new Uint8Array(20 * 1024 * 1024).map((_, i) => (i * 31) % 251);
  const file = await upload(alia, bytes);
  assert.equal((await zangar.get(`files/link?id=${file}`)).status, 404, 'not attached yet');
  const page = (await make(alia, { kind: 'book', owner: 'alia' })).item.id;
  assert.equal((await alia.post('items/attach', { item: page, file })).ok, true);
  assert.equal((await zangar.get(`files/link?id=${file}`)).status, 404, 'closed page');
  assert.equal((await zangar.post('items/attach', { item: (await make(zangar, {})).item.id, file })).status, 404);
  const open = (await make(alia, {})).item.id;
  await alia.post('items/attach', { item: open, file });
  const link = await zangar.get(`files/link?id=${file}`);
  assert.deepEqual(new Uint8Array(await (await fetch(link.url)).arrayBuffer()), bytes);

  for (const id of [open, page]) { await alia.post('items/trash', { id }); await alia.post('trash/purge', { id }); }
  assert.equal(sql(`select count(*) from files where id='${file}'`), '0');
  assert.equal((await fetch(link.url)).status, 404);
  for (const mime of ['text/html', 'image/svg+xml', 'application/pdf']) {
    assert.equal((await alia.post('files/start', { name: 'x', mime, size: 10 })).error, 'wrong_file_type');
  }
});

test('dreams and thoughts: written without edit mode, but opening them to guests needs it', async () => {
  const b = await admin('zangar', false), id = crypto.randomUUID(), page = { id, kind: 'dream', owner: 'shared', category: 'dream', title: 'Тау', status: 'dream' };
  assert.equal((await b.post('items/save', { ...page, version: 0 })).status, 200);
  assert.equal((await b.post('items/save', { ...page, version: 1, status: 'done' })).item.status, 'done');
  assert.equal((await b.post('items/save', { ...page, version: 2, guest_visible: true })).error, 'edit_mode_off');
  assert.equal((await b.post('items/save', { ...page, id: crypto.randomUUID(), version: 0, guest_visible: true })).error, 'edit_mode_off');
  assert.equal((await b.post('items/trash', { id })).ok, true);
  assert.equal((await b.post('trash/restore', { id })).status, 200);
  assert.equal((await b.post('trash/purge', { id })).error, 'edit_mode_off');
  const day = await make(await admin('alia', true), {});
  assert.equal((await b.post('items/save', { id: day.item.id, version: 1, kind: 'dream', title: 'x' })).error, 'edit_mode_off', 'other things stay behind the password');
  assert.equal((await b.post('items/save', { id: day.item.id, version: 0, kind: 'dream', owner: 'shared', title: 'x' })).error, 'edit_mode_off');
  assert.equal((await b.post('items/trash', { id: day.item.id })).error, 'edit_mode_off');
  await b.post('edit', { password: EDIT });
  assert.equal((await b.post('edit/off')).editUntil, null);
  assert.equal((await make(b, {})).error, 'edit_mode_off');
  assert.equal((await new Browser().post('edit/off')).status, 401);
});

test('guests: see only what is open, change nothing, never the control room', async () => {
  assert.equal((await new Browser().login(GUEST)).error, 'wrong_password');
  const visitor = new Browser(); await visitor.login(MAIN);
  assert.equal((await visitor.get('me')).guestsOpen, false);
  assert.equal((await visitor.post('guest')).error, 'guests_closed');
  assert.equal((await new Browser().post('guest')).status, 401);
  assert.equal((await zangar.post('admin/passwords', { which: 'guest', current: 'nope', next: GUEST })).error, 'wrong_password');
  assert.equal((await zangar.post('admin/passwords', { which: 'guest', current: EDIT, next: MAIN })).error, 'password_in_use');
  assert.equal((await zangar.post('admin/passwords', { which: 'guest', current: EDIT, next: GUEST })).ok, true);
  assert.equal((await new Browser().login(GUEST)).error, 'wrong_password', 'still switched off');
  await zangar.post('admin/guests', { enabled: true });

  const closed = (await make(alia, { title: 'closed-title' })).item;
  const open = (await make(alia, { title: 'open-title', guest_visible: true })).item;
  const room = sql(`select id from rooms where owner='alia' limit 1`);
  const inClosedRoom = (await make(alia, { title: 'room-title', guest_visible: true, room_id: room })).item;
  const file = await upload(alia, new Uint8Array([1, 2, 3]));
  await alia.post('items/attach', { item: closed.id, file });

  const g = await guest();
  const seen = JSON.stringify(await g.get('items'));
  assert.ok(seen.includes('open-title') && !seen.includes('closed-title') && !seen.includes('room-title'));
  assert.equal((await g.get(`files/link?id=${file}`)).status, 404);
  assert.ok(!JSON.stringify(await g.get('me')).match(/hasPin|lastSeen/));
  for (const p of ['items/save', 'items/trash', 'trash/restore', 'trash/purge', 'items/attach', 'files/start', 'admin/guests',
    'admin/passwords', 'admin/character', 'admin/close', 'edit', 'pin']) assert.equal((await g.post(p, { password: EDIT })).status, 403, p);
  for (const p of ['admin', 'trash']) assert.equal((await g.get(p)).status, 403, p);

  // The first password is enough for a guest: no PIN, and the same narrow view
  assert.equal((await visitor.post('guest')).role, 'guest');
  assert.ok(!JSON.stringify(await visitor.get('items')).includes('closed-title'));
  assert.equal((await visitor.post('enter', { profile: 'alia', pin: '1111' })).status, 401);
  await visitor.post('logout');

  const s = await zangar.get('admin');
  assert.deepEqual([s.visits.now, s.visits.today, s.visits.total], [1, 2, 2]);
  await g.login(GUEST);
  assert.equal((await zangar.get('admin')).visits.today, 2, 'the same device counts once');
  assert.deepEqual(s.open.items.map((i: any) => i.id).sort(), [open.id, inClosedRoom.id].sort());
  await zangar.post('admin/close', { table: 'items', id: open.id });
  assert.equal((await g.get('items')).items.length, 0);

  await zangar.post('admin/passwords', { which: 'guest', current: EDIT, next: 'another-guest' });
  assert.equal((await g.get('items')).status, 401, 'a new guest password signs guests out');
});

test('characters: name, colours, photo', async () => {
  const photo = await upload(zangar, new Uint8Array([9, 9]));
  const r = await zangar.post('admin/character', { id: 'zangar', name: 'Заңғар ❤', look: { top: '#112233' }, avatar: photo });
  assert.equal(r.profiles.find((p: any) => p.id === 'zangar').avatar, photo);
  assert.equal((await alia.get(`files/link?id=${photo}`)).status, 200);
  const between = new Browser(); await between.login(MAIN);
  assert.equal((await between.get(`files/link?id=${photo}`)).status, 200, 'shown while choosing a character');
  assert.equal((await between.get(`files/link?id=${await upload(zangar, new Uint8Array([7]))}`)).status, 404);
  assert.equal((await zangar.post('admin/character', { id: 'zangar', look: { top: 'url(x)' } })).status, 400);
  assert.equal((await zangar.post('admin/character', { id: 'zangar', name: ' ' })).error, 'name_missing');
});

test('PIN change signs other devices out', async () => {
  const other = await admin('alia', false);
  assert.equal((await alia.post('pin', { current: '0000', next: '4321' })).error, 'wrong_pin');
  assert.equal((await alia.post('pin', { current: '1111', next: '12' })).error, 'pin_format');
  assert.equal((await alia.post('pin', { current: '1111', next: '4321' })).ok, true);
  assert.equal((await other.get('items')).status, 401);
  assert.equal((await alia.get('items')).status, 200);
  await alia.post('pin', { current: '4321', next: '1111' });
});

test('daily job: secret, backup, old trash with its files', async () => {
  assert.equal((await new Browser().get('cron/daily')).status, 401);
  const id = (await make(alia, {})).item.id, fresh = (await make(alia, {})).item.id;
  const file = await upload(alia, new Uint8Array([5]));
  await alia.post('items/attach', { item: id, file });
  await alia.post('items/trash', { id }); await alia.post('items/trash', { id: fresh });
  const left = await alia.post('files/start', { name: 'a', mime: 'video/mp4', size: 5 });
  sql(`update items set deleted_at = now() - interval '31 days' where id='${id}'`);
  sql(`update files set created_at = now() - interval '3 days' where id='${left.id}'`);
  const r = await new Browser().call('GET', 'cron/daily', undefined, { authorization: 'Bearer cron-test' });
  assert.equal(r.status, 200); assert.equal(r.backup, true); assert.equal(r.trash, 1);
  assert.equal(sql(`select count(*) from items where id in ('${id}','${fresh}')`), '1');
  assert.equal(sql(`select count(*) from files where id in ('${file}','${left.id}')`), '0');
});

test('changing the main password signs everyone else out', async () => {
  const other = await admin('alia', false);
  assert.equal((await zangar.post('admin/passwords', { which: 'main', current: EDIT, next: 'brand-new' })).ok, true);
  assert.equal((await other.get('items')).status, 401);
  assert.equal((await zangar.get('items')).status, 200);
  assert.equal((await new Browser().login(MAIN)).error, 'wrong_password');
});

test('the public key opens nothing in the database', () => {
  for (const role of ['anon', 'authenticated']) {
    assert.equal(sql(`select count(*) from information_schema.role_table_grants where grantee='${role}' and table_schema='public'`), '0');
    assert.equal(sql(`select has_function_privilege('${role}', 'begin_attempt(text,int,int,int)', 'execute')`), 'f');
  }
  assert.equal(sql(`select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity`), '0');
});
