// Inlines src/ into a single self-contained index.html (no dependencies, works offline apart from web fonts).
//   node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const order = ['data.js', 'engine.js', 'seed.js', 'money.js', 'ui.js', 'charts.js', 'customer.js', 'owner.js', 'owner2.js', 'app.js'];
const js = order.map(read).join('\n');
if (/<\/script/i.test(js)) throw new Error('JS must not contain "</script"');
const html = read('template.html')
  .replace('/*__CSS__*/', () => read('styles.css'))
  .replace('/*__JS__*/', () => js);
fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('built index.html (' + Math.round(html.length / 1024) + ' KB)');
