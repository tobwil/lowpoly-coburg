// Share pages: one small static page per landmark, tour, era and place, at /s/<id>/ (German) and /s/<id>/en/.
// Messengers and social networks never see the part after the # of a link, so #veste-coburg alone gives every
// shared link the same preview. These pages carry their own title, text and picture (Open Graph) and forward
// to the map at once. Runs after `vite build` (see vite.config.js); reads the data in dist/data.
// No scripts or requests to third parties: the pages are plain HTML.
import fs from 'node:fs';
import path from 'node:path';
import { ERA_TEXT, EPOCHS, TODAY } from '../src/eras.js';

export const SITE = (process.env.SITE_URL || 'https://minicoburg.de').replace(/\/$/, '');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// previews show about two lines: cut at a word, not inside one
function short(s, n = 180) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.–-]$/, '') + ' …';
}

function page({ id, lang, title, desc, image, alt }) {
  const en = lang === 'en';
  const up = en ? '../../../' : '../../';
  const target = up + (en ? '?lang=en' : '') + '#' + id;
  const self = `${SITE}/s/${id}/${en ? 'en/' : ''}`;
  const site = 'MiniCoburg';
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · ${site}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex, follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${site}">
<meta property="og:locale" content="${en ? 'en_GB' : 'de_DE'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${self}">
<meta property="og:image" content="${SITE}/og/${image}.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(alt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" hreflang="${en ? 'de' : 'en'}" href="${SITE}/s/${id}/${en ? '' : 'en/'}">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<script src="/s/go.js" data-to="${esc(target)}"></script>
</head>
<body style="font:16px/1.4 system-ui,sans-serif;margin:2em">
<p><a href="${esc(target)}">${esc(title)}</a> · ${site}</p>
</body>
</html>
`;
}

/** writes dist/s/<id>/index.html and dist/s/<id>/en/index.html; returns the number of pages */
export function writeSharePages(dist) {
  const data = path.join(dist, 'data');
  const read = (f, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(data, f), 'utf8')); } catch { return fallback; } };
  const meta = read('meta.json', null);
  if (!meta) { console.warn('share pages: no data/meta.json, skipped'); return 0; }
  const tours = read('tours.json', []);
  const poi = read('poi.json', { items: [] });
  const hasImg = (id) => fs.existsSync(path.join(dist, 'og', id + '.jpg'));
  const img = (id) => (hasImg(id) ? id : 'start');
  const T = {
    de: { lm: 'Wahrzeichen in Coburg, als begehbares 3D-Modell.', tour: 'Geführter Rundgang durch Coburg', era: 'Zeitreise', place: 'in Coburg', view: 'Ansicht von {n} im 3D-Modell von Coburg' },
    en: { lm: 'Landmark in Coburg, as an explorable 3D model.', tour: 'Guided walk through Coburg', era: 'Time travel', place: 'in Coburg', view: 'View of {n} in the 3D model of Coburg' },
  };
  const items = [];
  for (const lm of meta.labels.filter((l) => l.kind !== 'place' && l.id)) {
    const info = lm.info || {};
    items.push({ id: lm.id, image: img(lm.id), de: { title: lm.name, desc: short(info.x) || T.de.lm }, en: { title: (info.en && info.en.n) || lm.name, desc: short(info.en && info.en.x) || T.en.lm } });
  }
  for (const tour of tours) {
    const id = 'tour-' + tour.id;
    const t = (l) => ({ title: `${tour[l].title}`, desc: short(`${T[l].tour}: ${tour[l].intro || ''}`) });
    items.push({ id, image: img(id), de: t('de'), en: t('en') });
  }
  for (const y of EPOCHS) {
    if (y === TODAY) continue;
    const id = 'zeit-' + y;
    const t = (l) => ({ title: ERA_TEXT[y][l].title, desc: short(ERA_TEXT[y][l].lead) });
    items.push({ id, image: img(id), de: t('de'), en: t('en') });
  }
  for (const p of poi.items || []) {
    if (!p.id) continue;
    const id = 'poi-' + p.id;
    const t = (l) => ({ title: p.n, desc: short(p.a ? `${p.a}, Coburg` : T[l].place) });
    items.push({ id, image: 'start', de: t('de'), en: t('en') });
  }
  // the jump into the map, as a file of its own: the Content-Security-Policy allows no inline scripts
  // (location.replace keeps the share page out of the back button's history; the meta refresh is the fallback)
  fs.mkdirSync(path.join(dist, 's'), { recursive: true });
  fs.writeFileSync(path.join(dist, 's', 'go.js'), "location.replace(document.currentScript.dataset.to);\n");
  let n = 0;
  for (const it of items) {
    for (const lang of ['de', 'en']) {
      const dir = path.join(dist, 's', it.id, lang === 'en' ? 'en' : '');
      fs.mkdirSync(dir, { recursive: true });
      const alt = it.image === 'start' ? (lang === 'en' ? 'MiniCoburg: the town of Coburg as a 3D model' : 'MiniCoburg: die Stadt Coburg als 3D-Modell') : T[lang].view.replace('{n}', it[lang].title);
      fs.writeFileSync(path.join(dir, 'index.html'), page({ id: it.id, lang, ...it[lang], image: it.image, alt }));
      n++;
    }
  }
  return n;
}

// CLI: node scripts/share-pages.mjs [dist]
if (import.meta.url === `file://${process.argv[1]}`) {
  const n = writeSharePages(path.resolve(process.argv[2] || 'dist'));
  console.log(`share pages: ${n}`);
}
