// Preview pictures for shared links (public/og/<id>.jpg, 1200 × 630): rendered from the app itself.
// Needs a build with data (npm run build after the pipeline). Run again when the model changes a lot:
//   node scripts/og-images.mjs            all pictures
//   node scripts/og-images.mjs veste-coburg tour-luther   only these
// The pictures are committed, so the nightly build does not need a browser.
import fs from 'node:fs';
import path from 'node:path';
import { preview } from 'vite';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright'); // the pre-installed one is fine

const OUT = path.resolve('public/og');
const W = 1200, H = 630;
// eras: the old town from the south-west, where wall, moat and gates show best
const OLD_TOWN = { x: -560, y: 47, z: 210, d: 750, h: 40, p: 36 };

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'warn' });
const base = 'http://localhost:4179/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.warn('page error:', e.message));

await page.goto(base + '?lang=de', { waitUntil: 'load' });
await page.waitForFunction(() => document.getElementById('loading').classList.contains('done'), null, { timeout: 240000 });
// only the 3D view, and a small mark of the site in the corner
await page.addStyleTag({ content: `
  body > *:not(#view):not(#ogmark) { display: none !important; }
  #ogmark { position: fixed; left: 18px; bottom: 16px; padding: 6px 12px; background: #fbf6ec; color: #2b2622;
    border: 3px solid #2b2622; font: bold 22px/1.2 ui-monospace, Menlo, Consolas, monospace; box-shadow: 4px 4px 0 #2b2622; }
  #ogmark span { font-weight: normal; color: #b4513a; }` });
await page.evaluate(() => {
  const m = document.createElement('div');
  m.id = 'ogmark';
  m.innerHTML = 'Coburg <span>low poly</span>';
  document.body.append(m);
});

async function settle() {
  // wait until the camera flight has ended (slow in a software renderer) and the map tiles are loaded
  await page.waitForFunction(() => {
    const { camera, world } = window.__app;
    const k = camera.position.toArray().map((v) => v.toFixed(1)).join();
    const still = window.__ogLast === k;
    window.__ogLast = k;
    return still && world && !world.busy;
  }, null, { timeout: 180000, polling: 800 }).catch(() => console.warn('  (timeout)'));
  await page.waitForTimeout(1200);
}
async function shot(id) {
  fs.mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, id + '.jpg'), type: 'jpeg', quality: 74 });
  console.log('og', id);
}

const targets = await page.evaluate(() => ({
  lms: window.__app.app.landmarks.map((l) => l.id),
  tours: window.__app.app.tours.map((t) => 'tour-' + t.id),
}));
const all = ['start', ...targets.lms, ...targets.tours, 'zeit-1530', 'zeit-1700', 'zeit-1900'];
const only = process.argv.slice(2);
// one way of looking for all pictures: from the south-west, the Veste on the hill behind
const VIEW = { h: 40, p: 30 };
const DIST = { 'veste-coburg': 560, 'landestheater': 420, 'hofgarten': 650 };
const HEADING = { 'schloss-eichhof': 200 }; // at the edge of the model: look inwards
for (const id of only.length ? all.filter((x) => only.includes(x)) : all) {
  await page.evaluate(([id, oldTown, view, dist, heading]) => {
    const { app, tours } = window.__app;
    tours.stop();
    app.sheet.close();
    app.setYear(9999);
    const lmView = (lm, d, hd) => app.showView({ x: lm.x, y: lm.y, z: lm.z, d, ...view, ...(hd ? { h: hd } : {}) });
    if (id === 'start') app.showView({ x: -150, y: 70, z: -60, d: 1706, h: 47, p: 17 }); // the map's start view
    else if (id.startsWith('zeit-')) app.showView({ ...oldTown, year: Number(id.slice(5)) });
    else if (id.startsWith('tour-')) {
      // the tour with its route, seen from above its first stop
      const tour = app.tours.find((t) => 'tour-' + t.id === id);
      app.startTour(tour);
      lmView(app.lmByName.get(tour.stops[0].lm), 650);
    } else lmView(app.landmarks.find((l) => l.id === id), dist[id] || 380, heading[id]);
  }, [id, OLD_TOWN, VIEW, DIST, HEADING]);
  await page.waitForTimeout(800);
  await page.evaluate(() => { const { app } = window.__app; app.orbit(false); });
  await settle();
  await page.evaluate(() => window.__app.app.orbit(false));
  await shot(id);
}

await browser.close();
await new Promise((r) => server.httpServer.close(r));
