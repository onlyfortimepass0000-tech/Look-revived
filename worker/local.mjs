// Run the real worker locally for testing: node worker/local.mjs [port]
// D1 is emulated with node:sqlite (in memory), so nothing touches the live database.
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mod = await import(path.join(root, 'dist', 'worker.js'));
const db = new DatabaseSync(':memory:');

function stmt(sql) {
  const mk = args => ({
    bind: (...a) => mk(a),
    async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; },
    async run() { db.prepare(sql).run(...args); return { success: true }; }
  });
  return mk([]);
}
const DB = { prepare: stmt, async batch(list) { for (const s of list) await s.run(); return []; } };

const port = Number(process.argv[2]) || 8787;
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = new Request('http://localhost:' + port + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
  const out = await mod.default.fetch(r, { DB });
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(port, () => console.log('local worker on http://localhost:' + port));
