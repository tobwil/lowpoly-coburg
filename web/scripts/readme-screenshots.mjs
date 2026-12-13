// Screenshots for the GitHub README (docs/screenshots/1-4, 1600 × 1000 desktop, 585 × 996 phone), from the app itself.
// Needs a build with data (npm run build after the pipeline, or the data mirrored from the live site):
//   node scripts/readme-screenshots.mjs            all four
//   node scripts/readme-screenshots.mjs 3          only these (1 map, 2 Veste with its text, 3 time travel 1530, 4 start page)
// 0-film.jpg is a still of the film's end card, made with the film.
import path from 'node:path';
import { preview } from 'vite';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright'); // the pre-installed one is fine

const OUT = path.resolve(process.env.README_OUT || '../docs/screenshots');
const only = process.argv.slice(2);
const want = (n) => !only.length || only.includes(String(n));
const CLOCK = Date.parse('2026-12-12T14:30:00+01:00'); // a Saturday afternoon in the title bar
const SEEN = ['coburg-welcome', 'coburg-intro', 'coburg-features', 'coburg-legend'];

const server = await preview({ preview: { port: 4183, strictPort: true }, logLevel: 'warn' });
const base = 'http://localhost:4183/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function settle(page) {
  // the camera flight has ended (slow in a software renderer) and the map tiles are loaded
  await page.waitForFunction(() => {
    const { camera, world } = window.__app;
    const k = camera.position.toArray().map((v) => v.toFixed(1)).join();
    const still = window.__rLast === k;
    window.__rLast = k;
    return still && world && !world.busy;
  }, null, { timeout: 180000, polling: 800 }).catch(() => console.warn('  (timeout)'));
  await page.waitForTimeout(1500);
}
async function open(seen, url, viewport, dpr, phone = false) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, colorScheme: 'light', locale: 'de-DE', isMobile: phone, hasTouch: phone });
  await ctx.addInitScript((keys) => { for (const k of keys) localStorage.setItem(k, '1'); }, seen);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.warn('page error:', e.message));
  await page.goto(base + url, { waitUntil: 'load' });
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 84, timeout: 300000 }).then(() => console.log('readme', name));

if (want(1) || want(2) || want(3)) {
  const { ctx, page } = await open(SEEN, '?lang=de', { width: 1280, height: 800 }, 1.25); // 1600 × 1000 pixels
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('done'), null, { timeout: 240000 });
  await page.evaluate((ms) => window.__app.setSim(ms), CLOCK);
  await settle(page);
  if (want(1)) await shot(page, '1-karte.jpg'); // the start view with the landmark labels
  if (want(2)) {
    await page.evaluate(() => { const { app } = window.__app; app.showLandmark(app.landmarks.find((l) => l.id === 'veste-coburg')); });
    await settle(page);
    await shot(page, '2-wahrzeichen-veste.jpg');
  }
  if (want(3)) {
    await page.evaluate(() => { const { app } = window.__app; app.sheet.close(); app.showTime(1530); });
    await page.evaluate((ms) => window.__app.setSim(ms), CLOCK);
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__app.app.showView({ x: -470, y: 47, z: 180, d: 1150, h: 30, p: 22, year: 1530 }));
    await settle(page);
    await shot(page, '3-zeitreise-1530.jpg');
  }
  await ctx.close();
}
if (want(4)) {
  // the start page on a phone, by day
  const { ctx, page } = await open([], '?lang=de', { width: 390, height: 664 }, 1.5, true);
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('done'), null, { timeout: 240000 });
  await page.waitForTimeout(3000);
  await shot(page, '4-startseite-handy.jpg');
  await ctx.close();
}

await browser.close();
await new Promise((r) => server.httpServer.close(r));
