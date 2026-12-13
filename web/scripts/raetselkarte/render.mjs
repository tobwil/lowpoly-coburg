// Step 3: render every cut-out landmark (CACHE/lm/*.json) with three.js in headless Chromium -> CACHE/lmimg/<slug>.png + .json
// Needs `npm ci` in web/ (three) and Playwright. Usage: node scripts/raetselkarte/render.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright'); // NODE_PATH may point to a pre-installed one
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(HERE, '..', '..');
const CACHE = process.env.RK_CACHE || '/tmp/raetselkarte';
// statues are seen from lower down, buildings more from above (they stand on a map seen from above)
const LOW = new Set(['albert-denkmal', 'ernst-i-denkmal', 'ernst-ii-denkmal', 'josias-denkmal', 'gurken-alex']);
// seen from another side (radians, 0 = from the south): the Rathaus from the market square, so its front shows and the
// back wings round its courtyard hide behind it (Tobias, 13.12.: from the south they crowded the square)
const AZ = { rathaus: 2.76 };

const types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = u.startsWith('/cache/') ? path.join(CACHE, u.slice(7)) : u.startsWith('/node_modules/') ? path.join(WEB, u) : path.join(HERE, u);
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(s);
}).listen(8767);

const out = path.join(CACHE, 'lmimg');
fs.mkdirSync(out, { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(path.join(CACHE, 'lm')).map((f) => f.replace('.json', ''));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 900, height: 900 } });
pg.on('pageerror', (e) => console.log(e.message));
for (const f of names) {
  await pg.goto(`http://localhost:8767/view.html?f=${f}&az=${AZ[f] || 0}&el=${LOW.has(f) ? 30 : 55}`);
  await pg.waitForFunction('window.DONE', null, { timeout: 180000 });
  await pg.locator('canvas').screenshot({ path: path.join(out, f + '.png'), omitBackground: true });
  fs.writeFileSync(path.join(out, f + '.json'), JSON.stringify(await pg.evaluate('window.META')));
  console.log('rendered', f);
}
await b.close();
srv.close();
