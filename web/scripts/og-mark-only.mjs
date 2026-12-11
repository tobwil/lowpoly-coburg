// Put the current mark (og-mark.mjs) on the preview pictures that are already there, without rendering
// the map again: the new mark is drawn in a browser and pasted over the old one in the corner.
//   node scripts/og-mark-only.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { OG_MARK_CSS, OG_MARK_HTML } from './og-mark.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = path.resolve('public/og');
const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.jpg'));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(`<html><head><style>html,body{margin:0;background:transparent}
  #bg{position:fixed;inset:0;background-size:cover} ${OG_MARK_CSS}</style></head>
  <body><div id="bg"></div><div id="ogmark">${OG_MARK_HTML}</div></body></html>`);
for (const f of files) {
  const data = fs.readFileSync(path.join(OUT, f)).toString('base64');
  await page.evaluate((u) => new Promise((ok) => {
    const im = new Image();
    im.onload = () => { document.getElementById('bg').style.backgroundImage = `url(${u})`; requestAnimationFrame(() => requestAnimationFrame(ok)); };
    im.src = u;
  }), 'data:image/jpeg;base64,' + data);
  await page.screenshot({ path: path.join(OUT, f), type: 'jpeg', quality: 74 });
  console.log('og mark', f);
}
await browser.close();
