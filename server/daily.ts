import { gzipSync } from 'node:zlib';
import { db, q } from './db.js';
import { removeFiles } from './files.js';
import { Fail, type Ctx } from './http.js';
import { purgeItem, TRASH_DAYS } from './items.js';
import { digest } from './secrets.js';
import { storageReady, writeBackup } from './storage.js';

const TABLES = { profiles: 'id', settings: 'id', rooms: 'id', items: 'id', files: 'id', item_files: 'item_id', visits: 'day' };

async function dump(table: string, order: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (;;) {
    let query = db().from(table).select('*').order(order);
    if (table === 'item_files') query = query.order('file_id');
    if (table === 'visits') query = query.order('device_id');
    const page = (await q(query.range(rows.length, rows.length + 999))) as unknown[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

/** Once a day: backup, empty the old trash, tidy up. Vercel sends the secret; nobody else can run it. */
export async function daily(ctx: Ctx) {
  const secret = process.env.CRON_SECRET;
  if (!secret || digest(ctx.req.headers.get('authorization') ?? '') !== digest(`Bearer ${secret}`)) throw new Fail(401, 'signed_out');

  const tables: Record<string, unknown[]> = {};
  for (const [t, order] of Object.entries(TABLES)) tables[t] = await dump(t, order);
  const day = new Date().toISOString().slice(0, 10);
  const body = gzipSync(JSON.stringify({ day, tables }));
  const backup = await writeBackup(`db/${day}.json.gz`, new Uint8Array(body));

  const now = new Date().toISOString();
  const old = new Date(Date.now() - TRASH_DAYS * 86400_000).toISOString();
  const trash = (await q(db().from('items').select('id').lt('deleted_at', old).limit(200))) as { id: string }[];
  // Without storage the photos could not be deleted together with the item, so wait
  if (storageReady()) {
    for (const i of trash) await purgeItem(i.id);
    await removeFiles((await q(db().rpc('unused_files'))) as string[]);
  }
  await q(db().from('sessions').delete().lt('expires_at', now));
  await q(db().from('login_attempts').delete().lt('window_start', new Date(Date.now() - 86400_000).toISOString()));
  return { backup, trash: storageReady() ? trash.length : 0 };
}
