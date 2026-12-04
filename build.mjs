// Inlines src/ into a single self-contained index.html (no dependencies, works offline apart from web fonts).
//   node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const order = ['data.js', 'engine.js', 'seed.js', 'money.js', 'ui.js', 'charts.js', 'customer.js', 'owner.js', 'owner2.js', 'app.js'];
const js = order.map(read).join('\n');
// Safety guard: nothing may launch a payment app or payment request without going through a consent step.
const forbidden = [/upi:\/\//i, /intent:\/\//i, /new\s+PaymentRequest/, /pay\?pa=/i, /tez:\/\//i, /phonepe:\/\//i, /paytmmp:\/\//i];
const bad = forbidden.find(r => r.test(js.replace(/\/\*[\s\S]*?\*\//g, '')));
if (bad) throw new Error('Payment launch code found (' + bad + '). Payment apps may only be opened after explicit customer consent — see PAYMENTS in src/data.js.');
if (/<\/script/i.test(js)) throw new Error('JS must not contain "</script"');
const html = read('template.html')
  .replace('/*__CSS__*/', () => read('styles.css'))
  .replace('/*__JS__*/', () => js);
fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('built index.html (' + Math.round(html.length / 1024) + ' KB)');
