// Pictures for the start page (public/welcome/*.webp), rendered from the app itself.
// The start page follows the phone's light or dark mode: in dark mode it shows the town at night
// (opening picture and landmark gallery, files *-nacht.webp), otherwise by day.
// Needs a build with data (npm run build after the pipeline, or the data mirrored from the live site):
//   node scripts/welcome-images.mjs                 the night pictures
//   node scripts/welcome-images.mjs tag             the day pictures
//   node scripts/welcome-images.mjs nacht g-rathaus only these
// Also the pictures of the time slider chapter (zeit-heute, zeit-1530: with `tag`) and the night chapter (nacht).
// The pictures are committed, so the nightly build does not need a browser. Needs Python with Pillow.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { preview } from 'vite';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright'); // the pre-installed one is fine

const OUT = path.resolve(process.env.WELCOME_OUT || 'public/welcome'); // WELCOME_OUT: try out somewhere else
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'welcome-'));
const args = process.argv.slice(2);
const night = args[0] !== 'tag';
const only = args.filter((a, i) => !(i === 0 && (a === 'tag' || a === 'nacht'))); // `nacht nacht`: only the night chapter's picture
// the evening: the windows and the landmarks are lit (floodlight.js), the sky dark
const NIGHT_MS = Date.parse('2026-12-12T18:30:00+01:00');

// the opening picture: the Veste from the south, the sky above it for the title
const VESTE = { x: 592, y: 250, z: -465, d: 320, h: 5, p: 9 };
// [file, viewport width, height, output width, view or landmark id]
const HERO = [
  ['veste-breit-1600', 1600, 900, 1600, VESTE],
  ['veste-breit-1000', 1600, 900, 1000, VESTE],
  ['veste-hoch', 900, 1500, 900, { ...VESTE, y: 240, d: 480 }],
];
// the landmark gallery (GALLERY in src/welcome.js): the view after a tap on them, the Globe from the Ring
const OWN = {
  'veste-coburg': { x: 592, y: 215, z: -465, d: 300, h: 5, p: 9 }, // the south front, as in the share pictures
  'st-moriz': { lm: 'st-moriz', d: 170, h: 95, p: 18 }, // the west front with both towers, over the lane in front
  'globe-coburg': { x: -688.5, y: 49, z: 1352.9, d: 125, h: -20.7, p: 16 },
};
const GALLERY = ['veste-coburg', 'schloss-ehrenburg', 'marktplatz', 'rathaus', 'st-moriz', 'landestheater', 'globe-coburg', 'spitaltor', 'arkaden', 'schloss-callenberg'];
// camera height (radians) as in the day pictures: frameLandmark would keep the current one for buildings without a
// pitch of their own
const LOW = { 'schloss-ehrenburg': 0.5, rathaus: 0.5, landestheater: 0.5, spitaltor: 0.5, arkaden: 0.5, 'schloss-callenberg': 0.5 };
// the time slider chapter (day only: today and 1530, the old town from the south-west, as the era share pictures)
// and the night chapter (night only); these files carry no -nacht ending
const OLD_TOWN = { x: -560, y: 47, z: 210, d: 750, h: 40, p: 36 };
const SINGLE = night
  ? [['nacht', 1650, 1100, 1100, { x: -480, y: 50, z: 250, d: 440, h: 22, p: 24 }]]
  : [['zeit-heute', 1440, 960, 960, OLD_TOWN], ['zeit-1530', 1440, 960, 960, { ...OLD_TOWN, year: 1530 }]];
const JOBS = [...HERO, ...GALLERY.map((id) => ['g-' + id, 1200, 900, 600, OWN[id] || id]), ...SINGLE.map((j) => [...j, true])]
  .filter(([f]) => !only.length || only.includes(f));

// scale down (sharper than rendering small) and save as WebP
const SHRINK = `import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
w = int(sys.argv[3])
im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
im.save(sys.argv[2], 'WEBP', quality=78, method=6)`;

const server = await preview({ preview: { port: 4181, strictPort: true }, logLevel: 'warn' });
const base = 'http://localhost:4181/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.warn('page error:', e.message));

await page.goto(base + '?lang=de&map', { waitUntil: 'load' }); // ?map: no start page
await page.waitForFunction(() => document.getElementById('loading').classList.contains('done'), null, { timeout: 240000 });
await page.addStyleTag({ content: 'body > *:not(#map), #map > *:not(#view) { display: none !important; }' });
if (night) {
  await page.evaluate((ms) => {
    window.__app.setSim(ms);
    const live = document.getElementById('sunReal');
    if (live.getAttribute('aria-pressed') !== 'true') live.click();
  }, NIGHT_MS);
}

async function settle() {
  // wait until the camera flight has ended (slow in a software renderer) and the map tiles are loaded
  await page.waitForFunction(() => {
    const { camera, world } = window.__app;
    const k = camera.position.toArray().map((v) => v.toFixed(1)).join();
    const still = window.__wLast === k;
    window.__wLast = k;
    return still && world && !world.busy;
  }, null, { timeout: 180000, polling: 800 }).catch(() => console.warn('  (timeout)'));
  await page.waitForTimeout(1500); // the floodlights fade in
}

for (const [file, vw, vh, ow, target, single] of JOBS) {
  await page.setViewportSize({ width: vw, height: vh });
  await page.waitForTimeout(300);
  await page.evaluate(([target, LOW]) => {
    const { app, tours, frameLandmark } = window.__app;
    tours.stop();
    app.sheet.close();
    app.setYear(9999);
    if (typeof target === 'string') {
      const lm = app.landmarks.find((l) => l.id === target);
      const pitch = LOW[target] ?? lm.pitch;
      frameLandmark(pitch == null ? lm : { ...lm, pitch });
    }
    else if (target.lm) {
      const lm = app.landmarks.find((l) => l.id === target.lm);
      app.showView({ x: lm.x, y: lm.y + (lm.t || 20) / 2, z: lm.z, d: target.d, h: target.h, p: target.p });
    } else app.showView(target);
  }, [target, LOW]);
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__app.app.orbit(false));
  await settle();
  const png = path.join(TMP, file + '.png');
  await page.screenshot({ path: png });
  const name = file + (night && !single ? '-nacht' : '') + '.webp';
  fs.mkdirSync(OUT, { recursive: true });
  execFileSync('python3', ['-c', SHRINK, png, path.join(OUT, name), String(ow)]);
  console.log('welcome', name);
}

await browser.close();
await new Promise((r) => server.httpServer.close(r));
fs.rmSync(TMP, { recursive: true, force: true });
