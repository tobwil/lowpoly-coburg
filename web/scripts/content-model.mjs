// One plain, bilingual model of everything MiniCoburg says about Coburg: landmarks, tours (with the children's
// version and the narration), places (museums, parking, toilets, tourist information) and the eras of the time
// slider. Read from the built data (dist/data) after `vite build`. The text pages for search engines, llms.txt,
// the full-text file and the MCP server (netlify/functions/mcp.mts, via /data/content.json) all use this model,
// so they always say the same thing as the map.
import fs from 'node:fs';
import path from 'node:path';
import { ERA_TEXT, EPOCHS, TODAY } from '../src/eras.js';

export const SITE = (process.env.SITE_URL || 'https://minicoburg.de').replace(/\/$/, '');
export const LANGS = ['de', 'en'];

export const LICENSE = {
  texts: 'CC BY 4.0',
  url: 'https://creativecommons.org/licenses/by/4.0/',
  attribution: 'Tobias Wilhelm, MiniCoburg – https://minicoburg.de – CC BY 4.0',
  // the narrator's voice is Tobias's own: playing it is fine, anything else is not
  audio: {
    de: 'Die Audios sind nur zum Anhören auf MiniCoburg bestimmt. Die Sprecherstimme ist die eigene Stimme von Tobias Wilhelm; alle Rechte vorbehalten. Die Aufnahmen dürfen nicht heruntergeladen, weiterverwendet, bearbeitet oder zum Trainieren, Nachbilden oder Klonen einer Stimme genutzt werden.',
    en: 'The recordings are for listening on MiniCoburg only. The narrator’s voice is Tobias Wilhelm’s own; all rights reserved. The recordings must not be downloaded, reused, edited, or used to train, imitate or clone a voice.',
  },
  third: 'Geodaten © Bayerische Vermessungsverwaltung (CC BY 4.0) · © OpenStreetMap-Mitwirkende (ODbL) · Fahrplan gtfs.de / DELFI e.V. (CC BY 4.0)',
};

// Paths of the text pages. German at the root, English under /en/.
export const SECTIONS = {
  hub: { de: '/entdecken/', en: '/en/explore/' },
  landmarks: { de: '/wahrzeichen/', en: '/en/landmarks/' },
  tours: { de: '/touren/', en: '/en/tours/' },
  places: { de: '/orte/', en: '/en/places/' },
  eras: { de: '/zeitreise/', en: '/en/time-travel/' },
  ai: { de: '/ki/', en: '/en/ai/' },
  news: { de: '/neu/', en: '/en/whats-new/' },
};

export const CATEGORIES = {
  museum: { de: 'Museum', en: 'Museum', pl: { de: 'Museen', en: 'Museums' } },
  parking: { de: 'Parken', en: 'Parking', pl: { de: 'Parkhäuser und Parkplätze', en: 'Car parks' } },
  toilets: { de: 'Öffentliche Toilette', en: 'Public toilet', pl: { de: 'Öffentliche Toiletten', en: 'Public toilets' } },
  info: { de: 'Information', en: 'Information', pl: { de: 'Tourist-Information und Service', en: 'Tourist information and service' } },
};

/** link into the 3D map: the app reads the language from ?lang= and the target from the # */
export const mapUrl = (hash, lang) => `${SITE}/${lang === 'en' ? '?lang=en' : ''}#${hash}`;
const asset = (f) => (f ? `${SITE}/${String(f).replace(/^\.?\//, '')}` : null);

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const r6 = (v) => Math.round(v * 1e6) / 1e6;
// links partly come from OpenStreetMap: only plain web addresses are passed on (never javascript: or data:)
const webUrl = (u) => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : null);

/** great-circle distance in metres */
export function distance(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// walking length of a tour: its path is one polyline per leg, flat x, z pairs in metres (see src/route.js)
function pathLength(paths) {
  let m = 0;
  for (const line of paths || []) {
    for (let i = 2; i + 1 < line.length; i += 2) m += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
  }
  return Math.round(m / 10) * 10;
}

const audio = (a) => {
  if (!a) return null;
  const out = {};
  for (const l of LANGS) if (a[l] && a[l].f) out[l] = { url: asset(a[l].f), seconds: Math.round(a[l].d || 0) };
  return Object.keys(out).length ? out : null;
};

/** reads dist/data and returns the model, or null when there is no data (e.g. a build without the pipeline) */
export function loadContent(dist) {
  const data = path.join(dist, 'data');
  const read = (f, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(data, f), 'utf8')); } catch { return fallback; } };
  const meta = read('meta.json', null);
  if (!meta) return null;
  const toursRaw = read('tours.json', []);
  const poi = read('poi.json', { items: [] });
  const ogDir = path.join(dist, 'og');
  const image = (id) => (fs.existsSync(path.join(ogDir, id + '.jpg')) ? `${SITE}/og/${id}.jpg` : null);

  // ---- landmarks
  const landmarks = [];
  for (const l of meta.labels) {
    if (l.kind === 'place' || !l.id) continue;
    const info = l.info || {};
    const en = info.en || {};
    landmarks.push({
      id: l.id,
      name: { de: l.name, en: en.n || l.name },
      summary: { de: clean(info.x), en: clean(en.x) || clean(info.x) },
      history: { de: clean(info.h), en: clean(en.h) || clean(info.h) },
      sources: (info.s || []).filter(([, url]) => webUrl(url)).map(([title, url]) => ({ title, url })),
      lat: l.ll ? r6(l.ll[0]) : null,
      lon: l.ll ? r6(l.ll[1]) : null,
      station: /^bahnhof-/.test(l.id),
      image: image(l.id),
      audio: audio(info.a || l.a),
      map: { de: mapUrl(l.id, 'de'), en: mapUrl(l.id, 'en') },
      page: { de: SITE + SECTIONS.landmarks.de + l.id + '/', en: SITE + SECTIONS.landmarks.en + l.id + '/' },
      tours: [], places: [], near: [],
    });
  }
  const lmByName = new Map(landmarks.map((l) => [l.name.de, l]));

  // ---- places
  const places = [];
  for (const p of poi.items || []) {
    if (!p.id) continue;
    const lm = p.lm ? lmByName.get(p.lm) : null;
    const yes = (v) => (v === 'yes' ? true : v === 'no' ? false : null);
    places.push({
      id: p.id,
      category: p.c,
      name: { de: p.n, en: p.n },
      address: p.a ? `${p.a}, Coburg` : 'Coburg',
      lat: r6(p.ll[0]), lon: r6(p.ll[1]),
      hours: p.hrs ? { de: p.hrs.de || [], en: p.hrs.en || p.hrs.de || [] } : null,
      hoursUrl: webUrl(p.ohu),
      openingHoursOsm: p.oh || null,
      price: p.price ? { de: p.price.de, en: p.price.en || p.price.de } : null,
      priceUrl: webUrl(typeof p.t === 'string' ? p.t : p.t && p.t.de) ? (typeof p.t === 'string' ? { de: p.t, en: p.t } : { de: p.t.de, en: webUrl(p.t.en) || p.t.de }) : null,
      note: p.note ? { de: p.note.de, en: p.note.en || p.note.de } : null,
      phone: p.ph || null,
      website: webUrl(p.w),
      operator: p.op || null,
      capacity: p.cap ? Number(p.cap) || null : null,
      fee: yes(p.fee),
      wheelchair: yes(p.wc),
      checked: p.chk || null,
      landmark: lm ? lm.id : null,
      osm: p.osm ? `https://www.openstreetmap.org/${{ n: 'node', w: 'way', r: 'relation' }[p.osm[0]]}/${p.osm.slice(1)}` : null,
      map: { de: mapUrl('poi-' + p.id, 'de'), en: mapUrl('poi-' + p.id, 'en') },
      page: { de: SITE + SECTIONS.places.de + p.id + '/', en: SITE + SECTIONS.places.en + p.id + '/' },
      near: [],
    });
    if (lm) lm.places.push(p.id);
  }

  // museums and information desks inside a landmark (the pipeline links some by name, the rest by distance)
  for (const p of places) {
    if (p.landmark || !['museum', 'info'].includes(p.category)) continue;
    const lm = landmarks.find((l) => l.lat != null && distance([l.lat, l.lon], [p.lat, p.lon]) < 30);
    if (lm) { p.landmark = lm.id; lm.places.push(p.id); }
  }

  // ---- tours
  const tours = toursRaw.map((t) => {
    const stops = t.stops.map((s, i) => {
      const lm = lmByName.get(s.lm);
      const k = s.kids || null;
      return {
        n: i + 1,
        landmark: lm ? lm.id : null,
        name: lm ? { ...lm.name } : { de: s.lm, en: s.lm },
        text: { de: clean(s.de), en: clean(s.en) },
        audio: audio(s.audio),
        kids: k ? {
          icon: k.icon || null,
          text: { de: clean(k.de && k.de.text), en: clean(k.en && k.en.text) },
          quiz: LANGS.reduce((o, l) => {
            const q = k[l] || {};
            o[l] = { question: q.q || null, options: q.a || [], answer: Number.isInteger(k.ok) && q.a ? q.a[k.ok] : null, hint: q.hint || null, badge: q.badge || null };
            return o;
          }, {}),
          audio: audio(k.audio),
        } : null,
      };
    });
    const secs = (l, kids) => stops.reduce((n, s) => n + ((kids ? s.kids && s.kids.audio : s.audio)?.[l]?.seconds || 0), 0);
    const tour = {
      id: t.id,
      kidsOnly: t.only === 'kids', // a tour only for children: title, intro and stop texts are the kids version
      title: { de: t.de.title, en: t.en.title },
      intro: { de: clean(t.de.intro), en: clean(t.en.intro) },
      kids: t.kids ? { title: { de: t.kids.de.title, en: t.kids.en.title }, intro: { de: clean(t.kids.de.intro), en: clean(t.kids.en.intro) } } : null,
      stops,
      walkMetres: pathLength(t.path),
      listenMinutes: { de: Math.round(secs('de', t.only === 'kids') / 60), en: Math.round(secs('en', t.only === 'kids') / 60) },
      kidsListenMinutes: { de: Math.round(secs('de', true) / 60), en: Math.round(secs('en', true) / 60) },
      start: stops[0] && stops[0].landmark ? stops[0].landmark : null,
      image: image('tour-' + t.id),
      map: { de: mapUrl('tour-' + t.id, 'de'), en: mapUrl('tour-' + t.id, 'en') },
      page: { de: SITE + SECTIONS.tours.de + t.id + '/', en: SITE + SECTIONS.tours.en + t.id + '/' },
    };
    for (const s of stops) {
      const lm = landmarks.find((l) => l.id === s.landmark);
      if (lm && !lm.tours.some((x) => x.tour === t.id)) lm.tours.push({ tour: t.id, stop: s.n });
    }
    return tour;
  });

  // ---- eras of the time slider
  const eras = EPOCHS.filter((y) => y !== TODAY).map((y) => ({
    year: y,
    id: 'zeit-' + y,
    title: { de: ERA_TEXT[y].de.title, en: ERA_TEXT[y].en.title },
    lead: { de: clean(ERA_TEXT[y].de.lead), en: clean(ERA_TEXT[y].en.lead) },
    items: { de: ERA_TEXT[y].de.items || [], en: ERA_TEXT[y].en.items || [] },
    image: image('zeit-' + y),
    map: { de: mapUrl('zeit-' + y, 'de'), en: mapUrl('zeit-' + y, 'en') },
    page: { de: SITE + SECTIONS.eras.de + y + '/', en: SITE + SECTIONS.eras.en + y + '/' },
  }));

  // ---- what is nearby (for visitors: where to park, the next toilet; for search engines: links between pages)
  for (const l of landmarks) {
    if (l.lat == null) continue;
    l.near = places
      .map((p) => ({ id: p.id, category: p.category, metres: Math.round(distance([l.lat, l.lon], [p.lat, p.lon]) / 10) * 10 }))
      .filter((p) => p.metres <= 1200 && !l.places.includes(p.id))
      .sort((a, b) => a.metres - b.metres);
    // the closest of each kind, at most four
    const seen = new Set();
    l.near = l.near.filter((p) => (seen.has(p.category) ? false : seen.add(p.category))).slice(0, 4);
  }
  for (const p of places) {
    p.near = landmarks
      .filter((l) => l.lat != null)
      .map((l) => ({ id: l.id, metres: Math.round(distance([p.lat, p.lon], [l.lat, l.lon]) / 10) * 10 }))
      .filter((l) => l.metres <= 800)
      .sort((a, b) => a.metres - b.metres)
      .slice(0, 4);
  }

  return {
    site: {
      name: 'MiniCoburg',
      url: SITE + '/',
      description: {
        de: 'MiniCoburg ist eine interaktive 3D-Karte der ganzen Stadt Coburg (Oberfranken, Bayern) im Low-Poly-Stil: Wahrzeichen mit Geschichte, Museen, Parkhäuser, Toiletten und Tourist-Information mit Öffnungszeiten, geführte und vorgelesene Rundgänge, Rätseltouren für Kinder mit Türmer Hannes, Sammelpass und Urkunden, eine Rätselkarte zum Ausdrucken, eine Zeitreise in frühere Jahrhunderte und Busse und Züge live. Kostenlos, ohne Anmeldung, auf Deutsch und Englisch.',
        en: 'MiniCoburg is an interactive 3D map of the whole town of Coburg (Upper Franconia, Bavaria) in low-poly style: landmarks with their history, museums, car parks, toilets and tourist information with opening hours, guided walks with narration, riddle tours for children with Hannes the watchman, a badge book and certificates, a printable riddle map, a time travel into earlier centuries, and live buses and trains. Free, no sign-up, in German and English.',
      },
      notice: {
        de: 'MiniCoburg ist ein privates Projekt und kein Angebot der Stadt Coburg oder des Freistaats Bayern.',
        en: 'MiniCoburg is a private project and not a service of the City of Coburg or the Free State of Bavaria.',
      },
      author: 'Tobias Wilhelm',
      source: 'https://github.com/tobwil/lowpoly-coburg',
      license: LICENSE,
      mcp: SITE + '/mcp',
      attribution: meta.attribution || LICENSE.third,
    },
    updated: new Date().toISOString().slice(0, 10),
    landmarks, tours, places, eras,
  };
}
