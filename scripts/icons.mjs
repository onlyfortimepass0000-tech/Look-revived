// Draws the three home-screen icons (needs Playwright):  node scripts/icons.mjs
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const d = fs.readFileSync('src/defaults.js', 'utf8').match(/const LOGO_D = '([^']+)'/)[1];
const K = { customer: ['#8E1B2C', '#FFF6EA', ''], owner: ['#17402F', '#F2D28B', 'OWNER'], team: ['#EBC476', '#2B1A15', 'TEAM'] };
fs.mkdirSync('public/icons', { recursive: true });
const b = await chromium.launch(), p = await b.newPage();
for (const [k, [bg, fg, w]] of Object.entries(K)) for (const s of [192, 512]) {
  await p.setViewportSize({ width: s, height: s });
  const h = w ? 215 : 280, y = w ? 105 : 116, sc = h / 775;
  await p.setContent(`<body style="margin:0"><svg width="${s}" height="${s}" viewBox="0 0 512 512"><rect width="512" height="512" fill="${bg}"/><g transform="translate(${256 - 681 * sc / 2} ${y}) scale(${sc})"><path fill="${fg}" fill-rule="evenodd" d="${d}"/></g>${w ? `<text x="256" y="390" text-anchor="middle" font-family="Arial" font-weight="800" font-size="52" letter-spacing="5" fill="${fg}">${w}</text>` : ''}</svg>`);
  await p.screenshot({ path: `public/icons/${k}-${s}.png` });
}
await b.close();
