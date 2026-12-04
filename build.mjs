// Builds the single-file app and the Cloudflare Worker that serves it.
//   node build.mjs   ->  index.html (app)  +  dist/worker.js (app + API, ready to deploy)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const order = ['defaults.js', 'core.js', 'customer.js', 'owner.js', 'sample.js', 'app.js'];
const js = order.map(f => read('src/' + f)).join('\n');

// Safety guard: nothing in this project may start or request a payment.
// In production, a payment app may only be opened after the customer explicitly agrees (see README).
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const forbidden = [/upi:\/\//i, /intent:\/\//i, /new\s+PaymentRequest/, /pay\?pa=/i, /tez:\/\//i, /phonepe:\/\//i, /paytmmp:\/\//i];
const bad = forbidden.find(r => r.test(strip(js)) || r.test(strip(read('worker/worker.js'))));
if (bad) throw new Error('Payment launch code found (' + bad + '). Payment apps may only be opened after explicit customer consent.');
if (/<\/script/i.test(js)) throw new Error('JS must not contain "</script"');

const html = read('src/template.html').replace('/*__CSS__*/', () => read('src/styles.css')).replace('/*__JS__*/', () => js);
fs.writeFileSync(path.join(root, 'index.html'), html);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const worker = read('src/defaults.js') + '\n' + read('worker/worker.js').replace("'@@HTML@@'", () => JSON.stringify(html));
fs.writeFileSync(path.join(root, 'dist/worker.js'), worker);
console.log('built index.html (' + Math.round(html.length / 1024) + ' KB) and dist/worker.js (' + Math.round(worker.length / 1024) + ' KB)');
