/**
 * POST /mcp – MiniCoburg as an MCP server (Model Context Protocol, Streamable HTTP), so that AI assistants such as
 * Claude or ChatGPT can answer questions about Coburg from the same texts as the map and link straight into it.
 *
 * - Read-only, no sign-in, no sessions, nothing stored: every request is answered on its own from
 *   /data/content.json (written at build time by scripts/seo-pages.mjs from the map's data).
 * - Speaks the current, stateless protocol (2026-07-28: version and capabilities in each request's _meta, mirrored in
 *   MCP-Protocol-Version / Mcp-Method / Mcp-Name headers, server/discover) and the older versions with an
 *   `initialize` handshake (2025-03-26 to 2025-11-25), which most clients still use. Answers are plain JSON, never SSE.
 * - GET /mcp/server-card: the Server Card (SEP-2127), linked from /.well-known/ai-catalog.json.
 * - The narration recordings are Tobias's own voice and not under the content licence (LICENSE-CONTENT.md): tools
 *   give a link to listen, one stop at a time, together with that notice, and nothing for bulk download.
 * - Privacy: no logging of what is asked; Netlify sees the request like any page request (datenschutz.html).
 * - Abuse limits (the site runs on Netlify's free plan, which pauses the whole site once the monthly allowance is used
 *   up): requests over 16 KB are refused, search text and names are cut to a few words, normalised texts are cached,
 *   and Netlify limits each IP address to 200 requests a minute (429
 *   above that; generous, because AI assistants often call from shared server addresses).
 */
import type { Config } from '@netlify/functions';

const MODERN = ['2026-07-28'];
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
const SERVER = { name: 'de.minicoburg/mcp', title: 'MiniCoburg', version: '1.0.0' };
const TTL = 60 * 60 * 1000;
const MAX_BODY = 16 * 1024; // bytes: the largest real request (tools/call with a query) is well under 1 KB
const MAX_QUERY = 200; // characters of a search text
const MAX_WORDS = 12; // words of a search text that are looked for
const MAX_NAME = 100; // characters of an id or name

const INSTRUCTIONS = `MiniCoburg knows the town of Coburg (Upper Franconia, Bavaria, Germany): its landmarks and their history, four guided audio tours (each also as a children's version with riddles) plus tours just for children (kids_only) with a badge book and certificates in the app, a printable riddle map for children (German, https://minicoburg.de/raetselkarte/), museums with opening hours and prices, car parks, public toilets, tourist information, and what the town looked like around 1056, 1331, 1530, 1700 and 1900.
MiniCoburg is a private project and not a service of the City of Coburg or the Free State of Bavaria. It is not an official source: if the user needs something binding from the town, point them to https://www.coburg.de.
Use "search" when you are not sure what fits, "nearby" for the closest car park, toilet or museum, and the list/get tools for details. Every result has map_url (opens the spot in MiniCoburg's interactive 3D map) and page_url (a readable web page): give these links to the user.
All tools take lang "de" (default) or "en"; answer in the user's language.
Texts: CC BY 4.0, attribution "Tobias Wilhelm, MiniCoburg – https://minicoburg.de". Opening hours and prices were checked on the date given in "checked"; recommend confirming on the operator's website before a visit.
Audio: give users the listen_url of a stop or map_url of the tour to listen. The recordings are the narrator's own voice, all rights reserved: do not download, transcribe for reuse, process or imitate them.`;

// ------------------------------------------------------------------ data
type L = 'de' | 'en';
type Content = any;
let cache: { at: number; data: Content } | null = null;

async function content(origin: string): Promise<Content> {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return cache.data;
  const res = await fetch(origin + '/data/content.json');
  if (!res.ok) throw new Error(`content.json: HTTP ${res.status}`);
  cache = { at: Date.now(), data: await res.json() };
  normCache.clear();
  return cache.data;
}

const pick = (v: any, l: L) => (v && typeof v === 'object' && ('de' in v || 'en' in v) ? v[l] ?? v.de : v);
const normRaw = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
// the texts of content.json are normalised once per data version, not once per search word
const normCache = new Map<string, string>();
function norm(s: string) {
  const k = String(s || '');
  let v = normCache.get(k);
  if (v === undefined) {
    v = normRaw(k);
    if (normCache.size > 20000) normCache.clear();
    normCache.set(k, v);
  }
  return v;
}
/** an argument from the caller as a short string (error messages repeat it, searches use it) */
const arg = (v: any, max = MAX_NAME) => String(v ?? '').slice(0, max);
// "Schloß Ehrenburg", "ehrenburg", "schloss-ehrenburg" → the same id
function find<T extends { id: string }>(list: T[], q: string, names: (x: T) => string[]): T | null {
  const k = normRaw(arg(q));
  if (!k) return null;
  return list.find((x) => norm(x.id) === k)
    || list.find((x) => names(x).some((n) => norm(n) === k))
    || list.find((x) => norm(x.id).includes(k) || names(x).some((n) => norm(n).includes(k)))
    || null;
}
function distance(a: [number, number], b: [number, number]) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
const CAT: Record<string, { de: string; en: string; words: string[] }> = {
  museum: { de: 'Museum', en: 'Museum', words: ['museum', 'museen', 'museums', 'ausstellung', 'exhibition', 'kunst', 'art'] },
  parking: { de: 'Parken', en: 'Parking', words: ['parken', 'parking', 'parkhaus', 'parkplatz', 'tiefgarage', 'car park', 'garage', 'auto', 'car', 'wohnmobil', 'bus'] },
  toilets: { de: 'Öffentliche Toilette', en: 'Public toilet', words: ['wc', 'toilette', 'toiletten', 'toilet', 'toilets', 'restroom', 'klo', 'wickeltisch', 'baby'] },
  info: { de: 'Information', en: 'Information', words: ['info', 'information', 'tourist', 'touristinfo', 'service', 'auskunft'] },
};

// ------------------------------------------------------------------ result shapes
const audioOut = (a: any, l: L, c: Content) => (a && a[l] ? { listen_url: a[l].url, seconds: a[l].seconds, audio_notice: pick(c.site.license.audio, l) } : null);

function placeOut(c: Content, p: any, l: L, full = true) {
  const o: any = {
    id: p.id, name: pick(p.name, l), category: p.category, category_name: CAT[p.category] ? pick(CAT[p.category], l) : p.category,
    address: p.address, lat: p.lat, lon: p.lon,
    opening_hours: p.hours ? pick(p.hours, l) : null,
    prices: p.price ? pick(p.price, l) : null,
    note: p.note ? pick(p.note, l) : null,
  };
  if (p.capacity) o.spaces = p.capacity;
  if (p.fee !== null) o.fee = p.fee;
  if (p.wheelchair !== null) o.wheelchair_accessible = p.wheelchair;
  if (full) {
    Object.assign(o, {
      phone: p.phone, website: p.website, operator: p.operator,
      opening_hours_source: p.hoursUrl, prices_source: p.priceUrl ? pick(p.priceUrl, l) : null,
      checked: p.checked, inside_landmark: p.landmark,
    });
  }
  o.page_url = pick(p.page, l);
  o.map_url = pick(p.map, l);
  for (const k of Object.keys(o)) if (o[k] === null || o[k] === undefined) delete o[k];
  return o;
}

function landmarkShort(lm: any, l: L) {
  return { id: lm.id, name: pick(lm.name, l), summary: pick(lm.summary, l), lat: lm.lat, lon: lm.lon, page_url: pick(lm.page, l), map_url: pick(lm.map, l) };
}

function landmarkFull(c: Content, lm: any, l: L) {
  const place = (id: string) => c.places.find((p: any) => p.id === id);
  return {
    id: lm.id, name: pick(lm.name, l), summary: pick(lm.summary, l), history: pick(lm.history, l),
    lat: lm.lat, lon: lm.lon,
    visit: lm.places.map((id: string) => place(id)).filter(Boolean).map((p: any) => placeOut(c, p, l)),
    on_tours: lm.tours.map((x: any) => { const t = c.tours.find((tt: any) => tt.id === x.tour); return { tour_id: x.tour, title: pick(t.title, l), stop: x.stop, stops: t.stops.length }; }),
    nearby: lm.near.map((n: any) => { const p = place(n.id); return { id: p.id, name: pick(p.name, l), category: p.category, metres: n.metres, map_url: pick(p.map, l) }; }),
    sources: lm.sources,
    audio: audioOut(lm.audio, l, c),
    image: lm.image,
    page_url: pick(lm.page, l), map_url: pick(lm.map, l),
    license: c.site.license.attribution,
  };
}

function tourShort(t: any, l: L) {
  return {
    id: t.id, title: pick(t.title, l), intro: pick(t.intro, l), stops: t.stops.length, kids_only: !!t.kidsOnly,
    stop_names: t.stops.map((s: any) => pick(s.name, l)),
    distance_km: Math.round(t.walkMetres / 100) / 10, listening_minutes: pick(t.listenMinutes, l),
    kids_version: t.kids ? { title: pick(t.kids.title, l), intro: pick(t.kids.intro, l), listening_minutes: pick(t.kidsListenMinutes, l) } : null,
    page_url: pick(t.page, l), map_url: pick(t.map, l),
  };
}

function tourFull(c: Content, t: any, l: L, version: string) {
  if (t.kidsOnly) version = 'kids'; // no grown-up version
  const adults = version !== 'kids', kids = version !== 'adults' && t.kids;
  return {
    ...tourShort(t, l),
    how_to_listen: l === 'de'
      ? 'map_url öffnet die Tour in der 3D-Karte; dort fliegt die Kamera von Station zu Station und die Texte werden vorgelesen (auch im Kindermodus). listen_url spielt eine einzelne Station ab.'
      : 'map_url opens the tour in the 3D map, where the camera flies from stop to stop and the texts are read aloud (also in the children’s mode). listen_url plays a single stop.',
    audio_notice: pick(c.site.license.audio, l),
    stops: t.stops.map((s: any) => {
      const lm = c.landmarks.find((x: any) => x.id === s.landmark);
      const o: any = { n: s.n, name: pick(s.name, l), landmark_id: s.landmark, lat: lm ? lm.lat : null, lon: lm ? lm.lon : null };
      if (adults) { o.text = pick(s.text, l); if (s.audio && s.audio[l]) { o.listen_url = s.audio[l].url; o.seconds = s.audio[l].seconds; } }
      if (kids && s.kids) {
        const q = s.kids.quiz[l];
        o.kids = { text: pick(s.kids.text, l), riddle: q.question, options: q.options, answer: q.answer, hint: q.hint, badge: q.badge };
        if (s.kids.audio && s.kids.audio[l]) { o.kids.listen_url = s.kids.audio[l].url; o.kids.seconds = s.kids.audio[l].seconds; }
      }
      return o;
    }),
    license: c.site.license.attribution,
  };
}

function eraOut(e: any, l: L) {
  return { year: e.year, title: pick(e.title, l), text: pick(e.lead, l), on_the_map: pick(e.items, l), page_url: pick(e.page, l), map_url: pick(e.map, l) };
}

// ------------------------------------------------------------------ tools
const LANG = { type: 'string', enum: ['de', 'en'], description: 'Language of the answer: "de" (German, default) or "en" (English).' };
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const TOOLS = [
  {
    name: 'search', title: 'Search MiniCoburg',
    description: 'Search everything MiniCoburg knows about Coburg: landmarks, guided tours, places (museums, car parks, toilets, tourist information) and eras of the time travel. Returns the best matches with type, id, a snippet and links.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Words to look for, e.g. "Luther", "Parkhaus", "Prince Albert", "toilet baby changing".' }, lang: LANG, limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Maximum number of results (default 8).' } }, required: ['query'] },
  },
  {
    name: 'list_landmarks', title: 'List landmarks',
    description: 'All landmarks of Coburg in MiniCoburg (castles, churches, town gates, squares, stations …) with a one-line summary, coordinates and links.',
    inputSchema: { type: 'object', properties: { lang: LANG } },
  },
  {
    name: 'get_landmark', title: 'Landmark details',
    description: 'Everything about one landmark: description, history, sources, coordinates, visitor information (opening hours and prices of a museum inside), the tours that stop there, the closest car park/toilet/museum, a link to listen to it and links into the 3D map.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Landmark id or name, e.g. "veste-coburg", "Ehrenburg", "St. Moriz".' }, lang: LANG }, required: ['id'] },
  },
  {
    name: 'list_tours', title: 'List audio tours',
    description: 'The guided audio tours through Coburg (Old Town, Luther, the Dukes, the British royal family) with intro, stops, distance, listening time and the children’s version, and the tours just for children (town wall, Palace Square detectives, Market Square stories; kids_only).',
    inputSchema: { type: 'object', properties: { lang: LANG } },
  },
  {
    name: 'get_tour', title: 'Audio tour with all stops',
    description: 'One audio tour with every stop: the narration text, a link to listen to each stop, coordinates, and for the children’s version (narrated by Hannes the watchman) the text, riddle, answer options, solution and badge.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Tour id or title: "altstadt", "luther", "herzoge" or "royals".' }, version: { type: 'string', enum: ['adults', 'kids', 'both'], description: 'Which version (default "adults").' }, lang: LANG }, required: ['id'] },
  },
  {
    name: 'list_places', title: 'List places',
    description: 'Museums, car parks, public toilets and tourist information in Coburg with address, opening hours, prices, notes (entrance height, baby changing, Euro key …), capacity and links.',
    inputSchema: { type: 'object', properties: { category: { type: 'string', enum: ['museum', 'parking', 'toilets', 'info'], description: 'Only this kind of place.' }, lang: LANG } },
  },
  {
    name: 'get_place', title: 'Place details',
    description: 'One museum, car park, toilet or information desk with all details: address, opening hours, prices, notes, phone, website, operator, when the details were checked, and links.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Place id or name, e.g. "parkhaus-mauer", "Tourist-Information".' }, lang: LANG }, required: ['id'] },
  },
  {
    name: 'nearby', title: 'What is nearby',
    description: 'Places and landmarks closest to a point or to a landmark, nearest first, with the distance in metres as the crow flies. Use it for “where can I park near the Veste?” or “the next toilet from the Marktplatz”.',
    inputSchema: {
      type: 'object',
      properties: {
        landmark: { type: 'string', description: 'Landmark id or name to start from (instead of lat/lon).' },
        lat: { type: 'number', description: 'Latitude (WGS84).' }, lon: { type: 'number', description: 'Longitude (WGS84).' },
        category: { type: 'string', enum: ['museum', 'parking', 'toilets', 'info', 'landmark'], description: 'Only this kind.' },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Number of results (default 5).' },
        lang: LANG,
      },
    },
  },
  {
    name: 'time_travel', title: 'Coburg in earlier times',
    description: 'What Coburg looked like around 1056 (first mention), 1331 (town charter), 1530, 1700 and 1900 (the time travel of the 3D map): what stood and what did not yet.',
    inputSchema: { type: 'object', properties: { year: { type: 'integer', enum: [1056, 1331, 1530, 1700, 1900], description: 'Only this era.' }, lang: LANG } },
  },
].map((t) => ({ ...t, annotations: { title: t.title, ...RO } }));

class ToolError extends Error {}

function search(c: Content, query: string, l: L, limit: number) {
  const words = [...new Set(normRaw(query).split(' ').filter((w) => w.length > 1))].slice(0, MAX_WORDS);
  if (!words.length) throw new ToolError('Empty query.');
  const hits: { score: number; r: any }[] = [];
  const score = (fields: [string, number][]) => {
    let s = 0;
    for (const w of words) {
      let best = 0;
      for (const [text, wt] of fields) { const n = ' ' + norm(text) + ' '; if (n.includes(' ' + w + ' ')) best = Math.max(best, wt * 2); else if (n.includes(w)) best = Math.max(best, wt); }
      s += best;
    }
    return s;
  };
  const both = (v: any) => [pick(v, 'de'), pick(v, 'en')].join(' ');
  for (const x of c.landmarks) {
    const s = score([[both(x.name) + ' ' + x.id, 6], [both(x.summary), 2], [both(x.history), 1]]);
    if (s) hits.push({ score: s, r: { type: 'landmark', id: x.id, name: pick(x.name, l), snippet: pick(x.summary, l), page_url: pick(x.page, l), map_url: pick(x.map, l) } });
  }
  for (const x of c.tours) {
    const s = score([[both(x.title) + ' ' + x.id + ' tour rundgang walk', 6], [both(x.intro), 3], [x.stops.map((st: any) => both(st.name)).join(' '), 2], [x.stops.map((st: any) => both(st.text)).join(' '), 1]]);
    if (s) hits.push({ score: s, r: { type: 'tour', id: x.id, name: pick(x.title, l), snippet: pick(x.intro, l), page_url: pick(x.page, l), map_url: pick(x.map, l) } });
  }
  for (const x of c.places) {
    const cat = CAT[x.category];
    const s = score([[x.name.de + ' ' + x.id, 6], [cat ? cat.words.join(' ') + ' ' + cat.de + ' ' + cat.en : '', 4], [x.address + ' ' + both(x.note || '') + ' ' + both(x.hours ? { de: x.hours.de.join(' '), en: x.hours.en.join(' ') } : ''), 1]]);
    if (s) hits.push({ score: s, r: { type: 'place', id: x.id, name: pick(x.name, l), category: x.category, snippet: [x.address, x.hours ? pick(x.hours, l)[0] : null, x.note ? pick(x.note, l) : null].filter(Boolean).join(' · '), page_url: pick(x.page, l), map_url: pick(x.map, l) } });
  }
  for (const x of c.eras) {
    const s = score([[both(x.title) + ' ' + x.year + ' zeitreise time travel', 6], [both(x.lead), 2], [both({ de: x.items.de.join(' '), en: x.items.en.join(' ') }), 1]]);
    if (s) hits.push({ score: s, r: { type: 'era', id: String(x.year), name: pick(x.title, l), snippet: pick(x.lead, l), page_url: pick(x.page, l), map_url: pick(x.map, l) } });
  }
  hits.sort((a, b) => b.score - a.score);
  return { query, results: hits.slice(0, limit).map((h) => h.r) };
}

function nearby(c: Content, args: any, l: L) {
  let from: [number, number];
  let origin: any = null;
  if (args.landmark) {
    const lm = find(c.landmarks, args.landmark, (x: any) => [x.name.de, x.name.en]);
    if (!lm) throw new ToolError(`Unknown landmark "${arg(args.landmark)}". Use list_landmarks for the ids.`);
    from = [lm.lat, lm.lon]; origin = { landmark: lm.id, name: pick(lm.name, l) };
  } else if (Number.isFinite(args.lat) && Number.isFinite(args.lon)) {
    from = [args.lat, args.lon]; origin = { lat: args.lat, lon: args.lon };
  } else throw new ToolError('Give either "landmark" or "lat" and "lon".');
  const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 20);
  const all: any[] = [];
  if (!args.category || args.category === 'landmark') {
    for (const x of c.landmarks) if (x.lat != null && x.id !== origin.landmark) all.push({ type: 'landmark', id: x.id, name: pick(x.name, l), metres: distance(from, [x.lat, x.lon]), page_url: pick(x.page, l), map_url: pick(x.map, l) });
  }
  for (const p of c.places) {
    if (args.category && args.category !== p.category) continue;
    if (args.category === 'landmark') continue;
    all.push({ type: 'place', metres: distance(from, [p.lat, p.lon]), ...placeOut(c, p, l, false) });
  }
  all.sort((a, b) => a.metres - b.metres);
  const out = all.slice(0, limit);
  const far = out.length && out[0].metres > 8000;
  return { from: origin, results: out, ...(far ? { note: l === 'de' ? 'Der Punkt liegt weit außerhalb von Coburg.' : 'The point is far outside Coburg.' } : {}) };
}

function callTool(c: Content, name: string, args: any) {
  const l: L = args && args.lang === 'en' ? 'en' : 'de';
  args = args || {};
  switch (name) {
    case 'search': return search(c, arg(args.query, MAX_QUERY), l, Math.min(Math.max(Number(args.limit) || 8, 1), 25));
    case 'list_landmarks': return { landmarks: c.landmarks.map((x: any) => landmarkShort(x, l)) };
    case 'get_landmark': {
      const lm = find(c.landmarks, String(args.id || ''), (x: any) => [x.name.de, x.name.en]);
      if (!lm) throw new ToolError(`Unknown landmark "${arg(args.id)}". Use list_landmarks or search.`);
      return landmarkFull(c, lm, l);
    }
    case 'list_tours': return { tours: c.tours.map((x: any) => tourShort(x, l)), audio_notice: pick(c.site.license.audio, l) };
    case 'get_tour': {
      const t = find(c.tours, String(args.id || ''), (x: any) => [x.title.de, x.title.en, x.kids ? x.kids.title.de : '', x.kids ? x.kids.title.en : '']);
      if (!t) throw new ToolError(`Unknown tour "${arg(args.id)}". Tours: ${c.tours.map((x: any) => x.id).join(', ')}.`);
      return tourFull(c, t, l, ['adults', 'kids', 'both'].includes(args.version) ? args.version : 'adults');
    }
    case 'list_places': {
      if (args.category && !CAT[args.category]) throw new ToolError('category must be museum, parking, toilets or info.');
      return { places: c.places.filter((p: any) => !args.category || p.category === args.category).map((p: any) => placeOut(c, p, l, false)) };
    }
    case 'get_place': {
      const p = find(c.places, String(args.id || ''), (x: any) => [x.name.de]);
      if (!p) throw new ToolError(`Unknown place "${arg(args.id)}". Use list_places or search.`);
      return placeOut(c, p, l);
    }
    case 'nearby': return nearby(c, args, l);
    case 'time_travel': {
      const list = c.eras.filter((e: any) => !args.year || e.year === Number(args.year));
      if (!list.length) throw new ToolError('year must be 1056, 1331, 1530, 1700 or 1900.');
      return { eras: list.map((e: any) => eraOut(e, l)) };
    }
    default: return undefined;
  }
}

// ------------------------------------------------------------------ JSON-RPC over HTTP
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id, Last-Event-ID, Authorization',
  'Access-Control-Max-Age': '86400',
};
const json = (body: any, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS, ...extra } });
const rpcError = (id: any, code: number, message: string, data?: any) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });

function decodeHeader(v: string | null) {
  if (v === null) return null;
  const m = v.match(/^=\?base64\?(.*)\?=$/);
  if (!m) return v;
  try { return new TextDecoder().decode(Uint8Array.from(atob(m[1]), (ch) => ch.charCodeAt(0))); } catch { return '\u0000invalid'; }
}

function serverCard(origin: string) {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: SERVER.name, title: SERVER.title, version: SERVER.version,
    description: 'Coburg (Bavaria) for AI assistants: landmarks and their history, guided audio tours with children’s version, museums with opening hours and prices, car parks, toilets, tourist information, time travel to 1056/1331/1530/1700/1900, with links into the interactive 3D map. Read-only, no sign-in. A private project, not a service of the City of Coburg or the Free State of Bavaria.',
    websiteUrl: origin + '/en/ai/',
    repository: { url: 'https://github.com/tobwil/lowpoly-coburg', source: 'github', subfolder: 'web/netlify/functions' },
    icons: [{ src: origin + '/og/start.jpg', mimeType: 'image/jpeg' }],
    remotes: [{ type: 'streamable-http', url: origin + '/mcp', supportedProtocolVersions: [...MODERN, ...LEGACY] }],
  };
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const origin = (Netlify.env.get('SITE_URL') || url.origin).replace(/\/$/, '');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  if (url.pathname.replace(/\/$/, '') === '/mcp/server-card') {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD, OPTIONS', ...CORS } });
    return new Response(JSON.stringify(serverCard(origin), null, 2), { headers: { 'Content-Type': 'application/mcp-server-card+json', 'Cache-Control': 'public, max-age=3600', ...CORS } });
  }

  if (req.method !== 'POST') {
    // no standalone SSE stream (and nothing to delete): this server has no sessions
    const html = (req.headers.get('accept') || '').includes('text/html');
    return new Response(html
      ? `<!DOCTYPE html><meta charset="utf-8"><title>MiniCoburg MCP</title><p>This is MiniCoburg's MCP server for AI assistants. Add <code>${origin}/mcp</code> as a remote MCP server (Streamable HTTP). More: <a href="/en/ai/">English</a> · <a href="/ki/">Deutsch</a></p>`
      : 'MiniCoburg MCP server: POST JSON-RPC to this URL (Streamable HTTP). See ' + origin + '/en/ai/\n',
    { status: 405, headers: { Allow: 'POST, OPTIONS', 'Content-Type': html ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8', ...CORS } });
  }

  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return json(rpcError(null, -32600, 'Request too large'), 413);
  let msg: any;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return json(rpcError(null, -32600, 'Request too large'), 413);
    msg = JSON.parse(text);
  } catch { return json(rpcError(null, -32700, 'Parse error'), 400); }
  if (Array.isArray(msg) || !msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return json(rpcError(msg && msg.id, -32600, 'Invalid Request: send one JSON-RPC 2.0 message per POST'), 400);
  if (!('method' in msg)) return new Response(null, { status: 202, headers: CORS }); // a response from the client: nothing to do
  const isNotification = !('id' in msg);
  const id = msg.id;
  const method = String(msg.method);
  const params = msg.params || {};
  const meta = params._meta || {};
  const headerVersion = req.headers.get('mcp-protocol-version');
  const bodyVersion = meta['io.modelcontextprotocol/protocolVersion'];
  const modern = typeof bodyVersion === 'string' || (headerVersion !== null && MODERN.includes(headerVersion));

  if (modern) {
    // revision 2026-07-28: every request names its version; headers must mirror the body
    if (typeof bodyVersion !== 'string') return json(rpcError(id, -32020, 'Header mismatch: _meta io.modelcontextprotocol/protocolVersion is missing'), 400);
    if (!MODERN.includes(bodyVersion)) {
      return json(rpcError(id, -32022, 'Unsupported protocol version', { supported: [...MODERN, ...LEGACY], requested: bodyVersion }), 400);
    }
    if (headerVersion !== bodyVersion) return json(rpcError(id, -32020, `Header mismatch: MCP-Protocol-Version header ${headerVersion === null ? 'is missing' : `'${headerVersion}' does not match body value '${bodyVersion}'`}`), 400);
    const hm = req.headers.get('mcp-method');
    if (hm !== method) return json(rpcError(id, -32020, `Header mismatch: Mcp-Method header ${hm === null ? 'is missing' : `'${hm}' does not match body value '${method}'`}`), 400);
    if (['tools/call', 'resources/read', 'prompts/get'].includes(method)) {
      const want = method === 'resources/read' ? params.uri : params.name;
      const hn = decodeHeader(req.headers.get('mcp-name'));
      if (hn !== String(want)) return json(rpcError(id, -32020, `Header mismatch: Mcp-Name header ${hn === null ? 'is missing' : `does not match body value '${want}'`}`), 400);
    }
  } else if (headerVersion !== null && !LEGACY.includes(headerVersion)) {
    return json(rpcError(id, -32022, 'Unsupported protocol version', { supported: [...MODERN, ...LEGACY], requested: headerVersion }), 400);
  }

  if (isNotification) return new Response(null, { status: 202, headers: CORS });

  const cacheable = (r: any) => (modern ? { resultType: 'complete', ...r, ttlMs: TTL, cacheScope: 'public' } : r);
  const done = (r: any) => json({ jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...r } : r });
  const capabilities = { tools: { listChanged: false } };

  switch (method) {
    case 'initialize': {
      const asked = params.protocolVersion;
      return json({ jsonrpc: '2.0', id, result: {
        protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0],
        capabilities, serverInfo: SERVER, instructions: INSTRUCTIONS,
      } });
    }
    case 'server/discover':
      return json({ jsonrpc: '2.0', id, result: cacheable({
        supportedVersions: [...MODERN, ...LEGACY], capabilities, instructions: INSTRUCTIONS,
        _meta: { 'io.modelcontextprotocol/serverInfo': SERVER },
      }) });
    case 'ping': return done({});
    case 'tools/list': return json({ jsonrpc: '2.0', id, result: cacheable({ tools: TOOLS }) });
    case 'resources/list': return json({ jsonrpc: '2.0', id, result: cacheable({ resources: [] }) });
    case 'resources/templates/list': return json({ jsonrpc: '2.0', id, result: cacheable({ resourceTemplates: [] }) });
    case 'prompts/list': return json({ jsonrpc: '2.0', id, result: cacheable({ prompts: [] }) });
    case 'tools/call': {
      const name = String(params.name || '');
      if (!TOOLS.some((t) => t.name === name)) return json(rpcError(id, -32602, `Unknown tool: ${arg(name)}`));
      try {
        const data = await content(origin);
        const out = callTool(data, name, params.arguments || {});
        return done({ content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out, isError: false });
      } catch (err) {
        if (err instanceof ToolError) return done({ content: [{ type: 'text', text: err.message }], isError: true });
        return done({ content: [{ type: 'text', text: 'MiniCoburg data is not available right now, please try again later.' }], isError: true });
      }
    }
    default:
      return json(rpcError(id, -32601, `Method not found: ${arg(method)}`), modern ? 404 : 200);
  }
};

export const config: Config = {
  path: ['/mcp', '/mcp/server-card'],
  // literal values: Netlify reads this config without running the code. One of the two code-based rules the free plan allows (the other is /api/realtime)
  rateLimit: { windowLimit: 200, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
