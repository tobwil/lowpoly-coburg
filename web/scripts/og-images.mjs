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
import { OG_MARK_CSS, OG_MARK_HTML } from './og-mark.mjs';

const OUT = path.resolve(process.env.OG_OUT || 'public/og'); // OG_OUT: try out somewhere else
const W = 1200, H = 630;
// eras: the old town from the south-west, where wall, moat and gates show best
const OLD_TOWN = { x: -560, y: 47, z: 210, d: 750, h: 40, p: 36 };
// the early eras (1056, 1331): wider, the valley with the hill, so castle and town (or farmsteads) both show
const EARLY = { x: -200, y: 70, z: 40, d: 1150, h: 46, p: 24 };

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'warn' });
const base = 'http://localhost:4179/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.warn('page error:', e.message));

await page.goto(base + '?lang=de&map', { waitUntil: 'load' }); // ?map: no start page
await page.waitForFunction(() => document.getElementById('loading').classList.contains('done'), null, { timeout: 240000 });
// only the 3D view, and the mark of the site in the corner: the Veste and "MiniCoburg" (src/logo.js)
await page.addStyleTag({ content: OG_MARK_CSS + `
  body > *:not(#map):not(#ogmark), #map > *:not(#view) { display: none !important; }` });
await page.evaluate((html) => {
  const m = document.createElement('div');
  m.id = 'ogmark';
  m.innerHTML = html;
  document.body.append(m);
}, OG_MARK_HTML);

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
const all = ['start', ...targets.lms, ...targets.tours, 'zeit-1056', 'zeit-1331', 'zeit-1530', 'zeit-1700', 'zeit-1900'];
const only = process.argv.slice(2);
// a few pictures need more than the tap view: the Veste is framed with its whole hill (the same view as the
// start page instead: south front, Bergfried left, Fürstenbau right)
const OWN_VIEW = { 'veste-coburg': { x: 592, y: 215, z: -465, d: 300, h: 5, p: 9 } };
const OWN_AZ = {}; // the Naturkundemuseum now has a tap view over the Hofgarten (FRONT, FRONT_PITCH in landmarks.py)
// landmarks: the same view as after a tap on them (frameLandmark in main.js: towards the main front,
// close enough that the whole building fills the picture; small ones from low down and near)
for (const id of only.length ? all.filter((x) => only.includes(x)) : all) {
  await page.evaluate(([id, oldTown, own, az, early]) => {
    const { app, tours, frameLandmark } = window.__app;
    tours.stop();
    app.sheet.close();
    app.setYear(9999);
    const lmById = (x) => app.landmarks.find((l) => l.id === x);
    if (id === 'start') app.showView({ x: -150, y: 70, z: -60, d: 1706, h: 47, p: 17 }); // the map's start view
    else if (id.startsWith('zeit-')) app.showView({ ...(Number(id.slice(5)) < 1500 ? early : oldTown), year: Number(id.slice(5)) });
    else if (id.startsWith('tour-')) {
      // the tour with its route, seen from above its first stop
      const tour = app.tours.find((t) => 'tour-' + t.id === id);
      app.startTour(tour);
      const lm = app.lmByName.get(tour.stops[0].lm);
      app.showView({ x: lm.x, y: lm.y, z: lm.z, d: 520, h: 40, p: 30, ...(tour.year ? { year: tour.year } : {}) }); // the town wall walk: around 1700
    } else {
      const lm = lmById(id);
      // a lost gate: in the latest era it stood in (as the app does)
      if (lm.to) app.setYear([1900, 1700, 1530].find((y) => y < lm.to && !(lm.from > y)));
      if (own[id]) return app.showView(own[id]);
      // no known front (lost gates, parks): from the south-west, like the map's start view;
      // a lost gate without a footprint: close up, as a tower of about 12 m radius (the wall: a stretch of it)
      const fix = { ...lm, ...(lm.view == null ? { view: -0.7 } : {}), ...(lm.fit || !lm.to ? {} : { fit: [lm.x, lm.z, id === 'stadtmauer' ? 50 : 12], pitch: 0.45 }), ...(az[id] != null ? { view: az[id] } : {}) };
      frameLandmark(fix);
    }
  }, [id, OLD_TOWN, OWN_VIEW, OWN_AZ, EARLY]);
  await page.waitForTimeout(800);
  await page.evaluate(() => { const { app } = window.__app; app.orbit(false); });
  await settle();
  await page.evaluate(() => window.__app.app.orbit(false));
  await shot(id);
}

await browser.close();
await new Promise((r) => server.httpServer.close(r));
