// Step 7: small pictures of the map pages for the overview (public/raetselkarte/img/vorschau-<round>.jpg).
// Usage: NODE_PATH=... node scripts/raetselkarte/preview.mjs (after pages.py)
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'raetselkarte');
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => {
  const f = path.join(OUT, decodeURIComponent(q.url.split(/[?#]/)[0]).replace(/^\/raetselkarte\//, '/'));
  if (!f.startsWith(OUT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(s);
}).listen(8768);
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1300, height: 1300 }, deviceScaleFactor: 1 });
for (const key of ['klein', 'gross', 'veste']) {
  await pg.goto(`http://localhost:8768/raetselkarte/${key}.html`);
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForTimeout(500);
  const page = pg.locator('.page').first();
  const box = await page.boundingBox();
  const scale = 800 / box.width; // 400 px wide, sharp on phones
  await pg.setViewportSize({ width: 1300, height: 1300 });
  const shot = await page.screenshot({ type: 'png' });
  const p2 = await b.newPage({ viewport: { width: 800, height: Math.round(box.height * scale) } });
  await p2.setContent(`<body style="margin:0"><img src="data:image/png;base64,${shot.toString('base64')}" style="width:800px;display:block"></body>`);
  await p2.screenshot({ path: path.join(OUT, 'img', `vorschau-${key}.jpg`), type: 'jpeg', quality: 80 });
  await p2.close();
  console.log('preview', key);
}
await b.close();
srv.close();
