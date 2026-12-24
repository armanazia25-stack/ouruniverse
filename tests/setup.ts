import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role: 'service_role', exp: 4102444800 })}`;
export const serviceKey = `${head}.${createHmac('sha256', 'local-test-secret-local-test-secret-1234').update(head).digest('base64url')}`;

/** Supabase serves PostgREST under /rest/v1; this tiny proxy does the same. */
export function supabaseProxy(port: number) {
  const s = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const { host: _h, connection: _c, 'content-length': _l, ...headers } = req.headers;
    const out = await fetch(`http://localhost:54330${req.url!.replace('/rest/v1', '')}`, {
      method: req.method, headers: headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined,
    });
    const h = Object.fromEntries(out.headers); delete h['content-length']; delete h['transfer-encoding']; delete h['content-encoding'];
    res.writeHead(out.status, h).end(Buffer.from(await out.arrayBuffer()));
  });
  s.listen(port);
  return s;
}

export function useStack(proxyPort: number) {
  Object.assign(process.env, {
    SUPABASE_URL: `http://localhost:${proxyPort}`, SUPABASE_SECRET_KEY: serviceKey,
    R2_ENDPOINT: 'http://localhost:54331', R2_ACCESS_KEY_ID: 'test', R2_SECRET_ACCESS_KEY: 'test',
    R2_BUCKET: 'media', R2_BACKUP_BUCKET: 'backup', CRON_SECRET: 'cron-test',
  });
}

export const sql = (text: string) =>
  execFileSync('psql', ['-h', '/tmp/ou-stack', '-p', '54329', '-U', 'postgres', '-tAqc', text], { encoding: 'utf8' }).trim();
