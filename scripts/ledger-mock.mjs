// Pretends to be the owner's deployed ledger script (runs the real src/ledger.gs on an in-memory sheet) so the whole app flow can be tested offline.
import http from 'node:http'; import { makeSheet } from './ledger-harness.mjs';
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], names = ['MASTER '];
for (let i = 0; i < 12; i++) { const d = new Date(Date.now() + 5.5 * 3600e3 + i * 864e5); if (i !== 3) names.push(d.getUTCDate() + '/' + (d.getUTCMonth() + 1) + ' (' + DAYS[d.getUTCDay()] + ')'); }   // like the real sheet, one day has no tab
const { tabs, ctx } = makeSheet(names); console.log('tabs', names.join(', '));
let free = 0; const calls = [];
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/calls') return res.end(JSON.stringify(calls));
  if (u.pathname === '/dump') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(Object.fromEntries(tabs.map(t => [t.name, t.g.slice(1).map((r, i) => [i + 2, ...r.slice(0, 18)]).filter(r => r.slice(2, 4).some(Boolean) || r.slice(4, 9).some(Boolean) || r[9 + 3] || r[13] )])))); return; }
  if (req.method === 'GET') { res.setHeader('content-type', 'application/json'); res.end(ctx.doGet({}).s); return; }
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    // LR_MOCK_SLOW=1 behaves like Google: one writer at a time, about 2.5 s per call plus 0.4 s per row, and it gives up after 25 s of waiting.
    if (!process.env.LR_MOCK_SLOW) return res.end(ctx.doPost({ postData: { contents: b } }).s);
    const rows = JSON.parse(b).items.length, took = 2500 + 400 * rows, wait = Math.max(0, free - Date.now()); calls.push(rows);
    if (wait > 25000) return res.end('err: Lock timeout');
    free = Date.now() + wait + took; setTimeout(() => res.end(ctx.doPost({ postData: { contents: b } }).s), wait + took);
  });
}).listen(8899, () => console.log('mock ledger on 8899'));
