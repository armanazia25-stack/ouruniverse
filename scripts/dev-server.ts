/** Local stand-in for Vercel: the page through Vite, /api through the same handler. */
import { createServer } from 'node:http';
import { createServer as createVite } from 'vite';
import { handle } from '../server/app.js';

const port = Number(process.env.PORT ?? 5173);
const vite = await createVite({ server: { middlewareMode: true }, appType: 'spa' });
createServer(async (req, res) => {
  if (!req.url?.startsWith('/api')) return vite.middlewares(req, res);
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  headers.set('x-real-ip', req.socket.remoteAddress ?? '');
  const out = await handle(new Request(`http://localhost:${port}${req.url}`, {
    method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
  }));
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(port, () => console.log(`http://localhost:${port}`));
