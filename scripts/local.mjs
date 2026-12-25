// Run the real API + app locally with an in-memory Postgres (PGlite) — nothing touches the live database.
//   npm i --no-save @electric-sql/pglite && node scripts/local.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pg = new PGlite();
globalThis.__LR_DB = {
  q: async (text, params) => (await pg.query(text, params || [])).rows,
  tx: async stmts => pg.transaction(async t => { const out = []; for (const s of stmts) out.push((await t.query(s[0], s[1] || [])).rows); return out; })
};
const api = (await import(path.join(root, 'api', 'index.js'))).default;
const port = Number(process.argv[2]) || 8787;
http.createServer(async (req, res) => {
  if (req.url.startsWith('/c/')) req.url = '/api/card/page?id=' + req.url.slice(3).split('?')[0];
  const f = path.join(root, 'public', path.normalize(req.url.split('?')[0]));
  if (/\.(png|webmanifest)$/.test(f) && fs.existsSync(f)) { res.writeHead(200, { 'content-type': f.endsWith('png') ? 'image/png' : 'application/manifest+json' }); res.end(fs.readFileSync(f)); return; }
  if (!req.url.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(root, 'index.html'))); return; }
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = new Request('http://localhost:' + port + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
  const out = await api.fetch(r);
  res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
}).listen(port, () => console.log('local app on http://localhost:' + port));
