// Text pages for search engines and AI assistants. The map itself is a canvas: a crawler that reads the start page
// finds almost no text. So after `vite build` this script writes, from the same data as the map
// (scripts/content-model.mjs):
//   - one page per landmark, tour, place and era, German at /wahrzeichen/<id>/ … and English at /en/landmarks/<id>/ …,
//     plus an overview per section and /entdecken/ (/en/explore/) as the hub, all with schema.org data (JSON-LD);
//     each page links into the 3D map;
//   - /ki/ (/en/ai/): how to use MiniCoburg from ChatGPT, Claude & Co.;
//   - sitemap.xml, robots.txt, llms.txt, llms-full.txt, /data/content.json (read by the MCP server),
//     /.well-known/ai-catalog.json (points AI clients to the MCP server) and /.well-known/tdmrep.json.
// Plain HTML and one stylesheet (public/seiten.css); the only script is the same visitor statistics as on the map.
import fs from 'node:fs';
import path from 'node:path';
import { loadContent, SITE, LANGS, SECTIONS, CATEGORIES, LICENSE } from './content-model.mjs';

// what's new: the same list as in the map's info menu (src/news.js)
const CHANGES = JSON.parse(fs.readFileSync(new URL('../src/changelog.json', import.meta.url), 'utf8'));

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function short(s, n = 155) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.–-]$/, '') + ' …';
}
const rel = (url) => url.replace(SITE, '') || '/';
const km = (m, l) => (m / 1000).toLocaleString(l === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: 1 }) + ' km';
const metres = (m, l) => (m >= 1000 ? km(m, l) : `${m} m`);
const ldJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

const COBURG = { '@type': 'City', name: 'Coburg', sameAs: ['https://www.wikidata.org/wiki/Q14821', 'https://de.wikipedia.org/wiki/Coburg'] };
const ADDRESS = { '@type': 'PostalAddress', addressLocality: 'Coburg', addressRegion: 'Bayern', addressCountry: 'DE' };

const T = {
  de: {
    hub: 'Coburg entdecken', news: 'Was ist neu', landmarks: 'Wahrzeichen', tours: 'Touren', places: 'Orte', eras: 'Zeitreise', ai: 'Für KI-Assistenten',
    home: 'Zur 3D-Karte', open3d: 'In 3D ansehen', startTour: 'Tour in 3D starten', openEra: 'Zeitreise in 3D ansehen',
    history: 'Geschichte', listen: 'Anhören', visit: 'Besuch', onTours: 'Auf diesen Touren', stop: 'Station', near: 'In der Nähe',
    sources: 'Quellen', stops: 'Stationen', walk: 'Strecke', listenTime: 'Hördauer', min: 'Min.', kids: 'Für Kinder',
    quiz: 'Rätsel', solution: 'Lösung', hint: 'Tipp', badge: 'Abzeichen', hours: 'Öffnungszeiten', price: 'Eintritt und Preise', priceParking: 'Preise',
    address: 'Adresse', phone: 'Telefon', web: 'Website', operator: 'Betreiber', capacity: 'Stellplätze', access: 'Rollstuhl',
    accessYes: 'zugänglich', accessNo: 'nicht zugänglich', fee: 'Gebühr', feeYes: 'kostenpflichtig', feeNo: 'kostenlos',
    checked: 'Angaben geprüft am', checkHours: 'Öffnungszeiten beim Betreiber', checkPrice: 'Preise beim Betreiber',
    osm: 'Auf OpenStreetMap', here: 'Hier', inside: 'Im Gebäude', audioNote: LICENSE.audio.de,
    lang: 'English', langCode: 'en', crumbs: 'Brotkrumen', menu: 'Bereiche', nav: 'Navigation',
    imprint: 'Impressum', privacy: 'Datenschutz', code: 'Quellcode', license: 'Texte',
    madeBy: 'MiniCoburg ist ein privates Projekt von Tobias Wilhelm, Coburg, und kein Angebot der Stadt Coburg oder des Freistaats Bayern.',
    km: 'Länge', all: 'Alle', lmIntro: 'Die Wahrzeichen von Coburg, jedes mit kurzer Beschreibung und Geschichte. Jede Seite führt direkt zum Gebäude in der 3D-Karte.',
    toursIntro: 'Geführte Rundgänge durch Coburg mit Erzähltext und Sprecherstimme, jeweils auch als Kinderfassung mit Türmer Hannes und Rätseln, dazu Touren nur für Kinder. In der 3D-Karte fliegt die Kamera von Station zu Station.',
    placesIntro: 'Museen, Parkhäuser, öffentliche Toiletten und Tourist-Information in Coburg, mit Öffnungszeiten, Preisen und Adresse. Die Angaben stammen aus amtlichen Quellen und von den Betreibern.',
    erasIntro: 'Wie sah Coburg früher aus? Die Zeitreise der 3D-Karte zeigt die Stadt um 1056, 1331, 1530, 1700 und 1900.',
    kidsVersion: 'Kinderfassung', of: 'von',
    lmType: 'Wahrzeichen in Coburg', station: 'Bahnhof in Coburg',
  },
  en: {
    hub: 'Explore Coburg', news: 'What’s new', landmarks: 'Landmarks', tours: 'Tours', places: 'Places', eras: 'Time travel', ai: 'For AI assistants',
    home: 'Open the 3D map', open3d: 'View in 3D', startTour: 'Start the tour in 3D', openEra: 'View this era in 3D',
    history: 'History', listen: 'Listen', visit: 'Visit', onTours: 'On these tours', stop: 'Stop', near: 'Nearby',
    sources: 'Sources', stops: 'Stops', walk: 'Distance', listenTime: 'Listening time', min: 'min', kids: 'For children',
    quiz: 'Riddle', solution: 'Answer', hint: 'Hint', badge: 'Badge', hours: 'Opening hours', price: 'Admission and prices', priceParking: 'Prices',
    address: 'Address', phone: 'Phone', web: 'Website', operator: 'Operator', capacity: 'Spaces', access: 'Wheelchair',
    accessYes: 'accessible', accessNo: 'not accessible', fee: 'Fee', feeYes: 'charged', feeNo: 'free',
    checked: 'Details checked on', checkHours: 'Opening hours from the operator', checkPrice: 'Prices from the operator',
    osm: 'On OpenStreetMap', here: 'Here', inside: 'In the building', audioNote: LICENSE.audio.en,
    lang: 'Deutsch', langCode: 'de', crumbs: 'Breadcrumbs', menu: 'Sections', nav: 'Navigation',
    imprint: 'Imprint', privacy: 'Privacy', code: 'Source code', license: 'Texts',
    madeBy: 'MiniCoburg is a private project by Tobias Wilhelm, Coburg, and not a service of the City of Coburg or the Free State of Bavaria.',
    km: 'Length', all: 'All', lmIntro: 'The landmarks of Coburg, each with a short description and its history. Every page leads straight to the building in the 3D map.',
    toursIntro: 'Guided walks through Coburg with narration, each also in a children’s version with Hannes the watchman and riddles, plus tours just for children. In the 3D map the camera flies from stop to stop.',
    placesIntro: 'Museums, car parks, public toilets and tourist information in Coburg, with opening hours, prices and address. The details come from official sources and the operators.',
    erasIntro: 'What did Coburg look like in the past? The time travel of the 3D map shows the town around 1056, 1331, 1530, 1700 and 1900.',
    kidsVersion: 'Children’s version', of: 'of',
    lmType: 'Landmark in Coburg', station: 'Railway station in Coburg',
  },
};

// ------------------------------------------------------------------ page frame
function frame({ lang, url, alt, title, desc, image, imageAlt, crumbs, body, ld, type = 'website' }) {
  const t = T[lang];
  const other = lang === 'de' ? 'en' : 'de';
  const de = lang === 'de' ? url : alt, en = lang === 'en' ? url : alt;
  const nav = ['landmarks', 'tours', 'places', 'eras'].map((k) => `<a href="${SECTIONS[k][lang]}">${t[k]}</a>`).join('\n      ');
  const crumbLd = crumbs && crumbs.length ? [{
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c[0], ...(c[1] ? { item: SITE + c[1] } : { item: url }) })),
  }] : [];
  const lds = [...(Array.isArray(ld) ? ld : ld ? [ld] : []), ...crumbLd];
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#fbf6ec">
<title>${esc(title)} – MiniCoburg</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="de" href="${de}">
<link rel="alternate" hreflang="en" href="${en}">
<link rel="alternate" hreflang="x-default" href="${de}">
<link rel="alternate" type="text/markdown" href="${SITE}/llms.txt" title="llms.txt">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="MiniCoburg">
<meta property="og:locale" content="${lang === 'en' ? 'en_GB' : 'de_DE'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image || SITE + '/og/start.jpg'}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(imageAlt || (lang === 'en' ? 'MiniCoburg: the town of Coburg as a 3D model' : 'MiniCoburg: die Stadt Coburg als 3D-Modell'))}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/seiten.css">
${lds.map((o) => `<script type="application/ld+json">${ldJson(o)}</script>`).join('\n')}
<script defer src="https://cloud.umami.is/script.js" data-website-id="8648afa0-2a40-4889-b6a5-0cfa0d3dc2cc"
  data-domains="minicoburg.de,www.minicoburg.de,coburg-lowpoly.netlify.app"
  data-do-not-track="true" data-exclude-hash="true" data-exclude-search="true"></script>
</head>
<body>
<header class="top">
  <a class="brand" href="/${lang === 'en' ? '?lang=en' : ''}" title="${t.home}"><span class="wm1">Mini</span>Coburg</a>
  <nav aria-label="${t.menu}">
      ${nav}
      <a href="${alt}" hreflang="${other}" lang="${other}" class="lang">${t.lang}</a>
  </nav>
</header>
<main>
${crumbs && crumbs.length ? `<nav class="crumbs" aria-label="${t.crumbs}">${crumbs.map((c, i) => (i < crumbs.length - 1 ? `<a href="${c[1]}">${esc(c[0])}</a>` : `<span aria-current="page">${esc(c[0])}</span>`)).join(' › ')}</nav>` : ''}
${body}
</main>
<footer>
  <p>${t.madeBy} ${t.license}: <a href="${LICENSE.url}">${LICENSE.texts}</a> (${esc(LICENSE.attribution.replace(' – CC BY 4.0', ''))}). ${esc(LICENSE.third)}.</p>
  <p><a href="/${lang === 'en' ? '?lang=en' : ''}">${t.home}</a> · <a href="${SECTIONS.hub[lang]}">${t.hub}</a> · <a href="${SECTIONS.news[lang]}">${t.news}</a> · <a href="${SECTIONS.ai[lang]}">${t.ai}</a> · <a href="/impressum.html">${t.imprint}</a> · <a href="/datenschutz.html">${t.privacy}</a> · <a href="https://github.com/tobwil/lowpoly-coburg">${t.code}</a></p>
</footer>
</body>
</html>
`;
}

const btn = (href, text) => `<p class="go"><a class="btn" href="${esc(href)}">${esc(text)}</a></p>`;
const fig = (src, alt) => (src ? `<figure><img src="${rel(src)}" width="1200" height="630" alt="${esc(alt)}" decoding="async"></figure>` : '');
const player = (a, l, label) => (a && a[l] ? `<p class="audio"><audio controls controlsList="nodownload noplaybackrate" preload="none" src="${rel(a[l].url)}" aria-label="${esc(label)}"></audio></p>` : '');
const lines = (arr) => (arr && arr.length ? `<ul>${arr.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : '');

// ------------------------------------------------------------------ pages
function landmarkPage(c, lm, l) {
  const t = T[l];
  const name = lm.name[l];
  const desc = short(lm.summary[l] || `${name}: ${t.lmType}`);
  const byId = (id) => c.places.find((p) => p.id === id);
  const inside = lm.places.map(byId).filter(Boolean);
  const tours = lm.tours.map((x) => ({ ...x, tour: c.tours.find((tt) => tt.id === x.tour) })).filter((x) => x.tour);
  let body = `<article>
<h1>${esc(name)}</h1>
<p class="kicker">${lm.station ? t.station : t.lmType}</p>
<p class="lead">${esc(lm.summary[l])}</p>
${btn(lm.map[l], t.open3d)}
${fig(lm.image, (l === 'de' ? 'Ansicht von {n} im 3D-Modell von Coburg' : 'View of {n} in the 3D model of Coburg').replace('{n}', name))}
${lm.history[l] ? `<h2>${t.history}</h2>\n<p>${esc(lm.history[l])}</p>` : ''}
${lm.audio && lm.audio[l] ? `<h2>${t.listen}</h2>\n${player(lm.audio, l, `${t.listen}: ${name}`)}\n<p class="small muted">${esc(t.audioNote)}</p>` : ''}`;
  if (inside.length) {
    body += `\n<h2>${t.visit}</h2>`;
    for (const p of inside) {
      body += `\n<h3><a href="${rel(p.page[l])}">${esc(p.name[l])}</a></h3>`;
      if (p.hours) body += `\n<p class="label">${t.hours}</p>${lines(p.hours[l])}`;
      if (p.price) body += `\n<p><span class="label">${t.price}:</span> ${esc(p.price[l])}</p>`;
    }
  }
  if (tours.length) {
    body += `\n<h2>${t.onTours}</h2>\n<ul>${tours.map((x) => `<li><a href="${rel(x.tour.page[l])}">${esc(x.tour.title[l])}</a> (${t.stop} ${x.stop} ${t.of} ${x.tour.stops.length})</li>`).join('')}</ul>`;
  }
  if (lm.near.length) {
    body += `\n<h2>${t.near}</h2>\n<ul>${lm.near.map((n) => { const p = byId(n.id); return `<li><a href="${rel(p.page[l])}">${esc(p.name[l])}</a> · ${CATEGORIES[p.category][l]} · ${metres(n.metres, l)}</li>`; }).join('')}</ul>`;
  }
  if (lm.sources.length) body += `\n<h2>${t.sources}</h2>\n<ul class="small">${lm.sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a></li>`).join('')}</ul>`;
  body += '\n</article>';
  const ld = {
    '@context': 'https://schema.org',
    '@type': lm.station ? ['TrainStation', 'TouristAttraction'] : ['TouristAttraction', 'LandmarksOrHistoricalBuildings'],
    '@id': lm.page.de + '#place',
    name, description: [lm.summary[l], lm.history[l]].filter(Boolean).join(' '),
    url: lm.page[l], inLanguage: l, address: ADDRESS, containedInPlace: COBURG,
    ...(lm.lat != null ? { geo: { '@type': 'GeoCoordinates', latitude: lm.lat, longitude: lm.lon } } : {}),
    ...(lm.image ? { image: lm.image } : {}),
    ...(lm.sources.length ? { sameAs: lm.sources.map((s) => s.url) } : {}),
    ...(lm.audio && lm.audio[l] ? { subjectOf: { '@type': 'AudioObject', name: `${t.listen}: ${name}`, contentUrl: lm.audio[l].url, encodingFormat: 'audio/mpeg', duration: `PT${lm.audio[l].seconds}S`, inLanguage: l, license: SITE + '/ki/#audio' } } : {}),
  };
  return { title: name, desc, image: lm.image, imageAlt: (l === 'de' ? 'Ansicht von {n} im 3D-Modell von Coburg' : 'View of {n} in the 3D model of Coburg').replace('{n}', name), body, ld, crumbs: [[t.hub, SECTIONS.hub[l]], [t.landmarks, SECTIONS.landmarks[l]], [name]] };
}

function tourPage(c, tour, l) {
  const t = T[l];
  const title = tour.title[l];
  const facts = `<ul class="facts"><li><span class="label">${t.stops}:</span> ${tour.stops.length}</li><li><span class="label">${t.walk}:</span> ${l === 'de' ? 'etwa' : 'about'} ${km(tour.walkMetres, l)}</li><li><span class="label">${t.listenTime}:</span> ${l === 'de' ? 'etwa' : 'about'} ${tour.listenMinutes[l]} ${t.min}</li></ul>`;
  let body = `<article>
<h1>${esc(title)}</h1>
<p class="lead">${esc(tour.intro[l])}</p>
${facts}
${btn(tour.map[l], t.startTour)}
${fig(tour.image, title)}
<p class="small muted">${esc(t.audioNote)}</p>
${tour.kidsOnly ? '' : '<ol class="stops">'}`;
  // a tour only for children has no grown-up version: its stops are the kids section below
  for (const s of tour.kidsOnly ? [] : tour.stops) {
    const lm = c.landmarks.find((x) => x.id === s.landmark);
    body += `\n<li><h2>${lm ? `<a href="${rel(lm.page[l])}">${esc(s.name[l])}</a>` : esc(s.name[l])}</h2>\n${player(s.audio, l, `${t.stop} ${s.n}: ${s.name[l]}`)}\n<p>${esc(s.text[l])}</p></li>`;
  }
  if (!tour.kidsOnly) body += '\n</ol>';
  if (tour.kids) {
    body += tour.kidsOnly ? '\n<section class="kids"><ol class="stops">' : `\n<section class="kids"><h2>${t.kids}: ${esc(tour.kids.title[l])}</h2>\n<p>${esc(tour.kids.intro[l])}</p>\n<ol class="stops">`;
    for (const s of tour.stops) {
      if (!s.kids) continue;
      const q = s.kids.quiz[l];
      body += `\n<li><h3>${s.kids.icon ? `<span aria-hidden="true">${s.kids.icon}</span> ` : ''}${esc(s.name[l])}</h3>\n${player(s.kids.audio, l, `${t.kidsVersion}, ${t.stop} ${s.n}: ${s.name[l]}`)}\n<p>${esc(s.kids.text[l])}</p>`;
      if (q.question) {
        body += `\n<p><span class="label">${t.quiz}:</span> ${esc(q.question)}</p>${q.options.length ? `<ul class="opts">${q.options.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}`;
        if (q.answer) body += `\n<details><summary>${t.solution}</summary><p>${esc(q.answer)}${q.badge ? ` · ${t.badge}: ${esc(q.badge)}` : ''}</p></details>`;
      }
      body += '</li>';
    }
    body += '\n</ol></section>';
  }
  body += '\n</article>';
  const ld = {
    '@context': 'https://schema.org', '@type': 'TouristTrip', '@id': tour.page.de + '#tour',
    name: title, description: tour.intro[l], url: tour.page[l], inLanguage: l,
    ...(tour.image ? { image: tour.image } : {}),
    touristType: l === 'de' ? ['Städtereisende', 'Familien mit Kindern', 'Schulklassen'] : ['City visitors', 'Families with children', 'School classes'],
    provider: { '@type': 'Person', name: 'Tobias Wilhelm', url: SITE + '/' },
    itinerary: {
      '@type': 'ItemList', numberOfItems: tour.stops.length,
      itemListElement: tour.stops.map((s) => {
        const lm = c.landmarks.find((x) => x.id === s.landmark);
        return { '@type': 'ListItem', position: s.n, item: { '@type': 'TouristAttraction', name: s.name[l], ...(lm ? { url: lm.page[l], ...(lm.lat != null ? { geo: { '@type': 'GeoCoordinates', latitude: lm.lat, longitude: lm.lon } } : {}) } : {}) } };
      }),
    },
  };
  const desc = short(`${tour.intro[l]} ${tour.stops.length} ${t.stops}, ${km(tour.walkMetres, l)}.`);
  return { title, desc, image: tour.image, imageAlt: title, body, ld, crumbs: [[t.hub, SECTIONS.hub[l]], [t.tours, SECTIONS.tours[l]], [title]] };
}

// OSM opening hours in their simplest form are also valid schema.org openingHours ("Mo-Fr 09:00-17:00")
function schemaHours(oh) {
  if (!oh) return null;
  if (oh === '24/7') return ['Mo-Su 00:00-24:00'];
  const parts = oh.split(/\s*;\s*/);
  const ok = parts.every((p) => /^(Mo|Tu|We|Th|Fr|Sa|Su)(-(Mo|Tu|We|Th|Fr|Sa|Su))?(,(Mo|Tu|We|Th|Fr|Sa|Su)(-(Mo|Tu|We|Th|Fr|Sa|Su))?)* \d\d:\d\d-\d\d:\d\d$/.test(p));
  return ok ? parts : null;
}

const PLACE_TYPE = { museum: 'Museum', parking: 'ParkingFacility', toilets: 'PublicToilet', info: 'TouristInformationCenter' };

function placePage(c, p, l) {
  const t = T[l];
  const name = p.name[l];
  const cat = CATEGORIES[p.category][l];
  const rows = [];
  rows.push([t.address, esc(p.address)]);
  if (p.capacity) rows.push([t.capacity, String(p.capacity)]);
  if (p.fee !== null && p.category !== 'museum') rows.push([t.fee, p.fee ? t.feeYes : t.feeNo]);
  if (p.wheelchair !== null) rows.push([t.access, p.wheelchair ? t.accessYes : t.accessNo]);
  if (p.operator) rows.push([t.operator, esc(p.operator)]);
  if (p.phone) rows.push([t.phone, `<a href="tel:${esc(p.phone.replace(/[^+\d]/g, ''))}">${esc(p.phone)}</a>`]);
  if (p.website) rows.push([t.web, `<a href="${esc(p.website)}" rel="noopener">${esc(p.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`]);
  const lm = p.landmark ? c.landmarks.find((x) => x.id === p.landmark) : null;
  let body = `<article>
<h1>${esc(name)}</h1>
<p class="kicker">${cat} · Coburg</p>
${p.note ? `<p class="lead">${esc(p.note[l])}</p>` : ''}
${btn(p.map[l], t.open3d)}
<dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  if (p.hours) body += `\n<h2>${t.hours}</h2>\n${lines(p.hours[l])}`;
  if (p.hoursUrl) body += `\n<p class="small"><a href="${esc(p.hoursUrl)}" rel="noopener">${t.checkHours}</a></p>`;
  if (p.price) body += `\n<h2>${p.category === 'parking' ? t.priceParking : t.price}</h2>\n<p>${esc(p.price[l])}</p>`;
  if (p.priceUrl) body += `\n<p class="small"><a href="${esc(p.priceUrl[l])}" rel="noopener">${t.checkPrice}</a></p>`;
  if (lm) body += `\n<h2>${t.inside}</h2>\n<p><a href="${rel(lm.page[l])}">${esc(lm.name[l])}</a>: ${esc(short(lm.summary[l], 220))}</p>`;
  const near = p.near.filter((n) => n.id !== p.landmark);
  if (near.length) body += `\n<h2>${t.near}</h2>\n<ul>${near.map((n) => { const x = c.landmarks.find((y) => y.id === n.id); return `<li><a href="${rel(x.page[l])}">${esc(x.name[l])}</a> · ${metres(n.metres, l)}</li>`; }).join('')}</ul>`;
  body += `\n<p class="small muted">${p.checked ? `${t.checked} ${new Date(p.checked + 'T12:00:00Z').toLocaleDateString(l === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. ` : ''}${p.osm ? `<a href="${esc(p.osm)}" rel="noopener">${t.osm}</a>` : ''}</p>\n</article>`;
  const oh = schemaHours(p.openingHoursOsm);
  const ld = {
    '@context': 'https://schema.org', '@type': PLACE_TYPE[p.category] || 'Place', '@id': p.page.de + '#place',
    name, url: p.page[l],
    description: [p.note && p.note[l], p.hours && p.hours[l].join('; '), p.price && p.price[l]].filter(Boolean).join(' · ') || `${cat}, Coburg`,
    address: { ...ADDRESS, streetAddress: p.address.replace(/, Coburg$/, '') },
    geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon },
    containedInPlace: lm ? { '@type': 'TouristAttraction', name: lm.name[l], url: lm.page[l] } : COBURG,
    ...(p.phone ? { telephone: p.phone } : {}),
    ...(p.website ? { sameAs: p.website } : {}),
    ...(oh ? { openingHours: oh } : {}),
    ...(p.capacity ? { maximumAttendeeCapacity: p.capacity } : {}),
    ...(p.fee !== null && p.category !== 'museum' ? { isAccessibleForFree: !p.fee } : {}),
    ...(p.wheelchair !== null ? { amenityFeature: { '@type': 'LocationFeatureSpecification', name: l === 'de' ? 'rollstuhlgerecht' : 'wheelchair accessible', value: p.wheelchair } } : {}),
  };
  const desc = short([cat, p.address, p.hours ? p.hours[l][0] : '', p.note ? p.note[l] : ''].filter(Boolean).join(' · '));
  return { title: `${name}`, desc, image: null, body, ld, crumbs: [[t.hub, SECTIONS.hub[l]], [t.places, SECTIONS.places[l]], [name]] };
}

function eraPage(c, e, l) {
  const t = T[l];
  const body = `<article>
<h1>${esc(e.title[l])}</h1>
<p class="lead">${esc(e.lead[l])}</p>
${btn(e.map[l], t.openEra)}
${fig(e.image, e.title[l])}
${lines(e.items[l])}
<p>${c.eras.filter((x) => x.year !== e.year).map((x) => `<a href="${rel(x.page[l])}">${esc(x.title[l])}</a>`).join(' · ')}</p>
</article>`;
  const ld = { '@context': 'https://schema.org', '@type': 'Article', headline: e.title[l], description: e.lead[l], url: e.page[l], inLanguage: l, about: COBURG, ...(e.image ? { image: e.image } : {}), author: { '@type': 'Person', name: 'Tobias Wilhelm' } };
  return { title: e.title[l], desc: short(e.lead[l]), image: e.image, imageAlt: e.title[l], body, ld, type: 'article', crumbs: [[t.hub, SECTIONS.hub[l]], [t.eras, SECTIONS.eras[l]], [e.title[l]]] };
}

// ------------------------------------------------------------------ overviews
const card = (href, title, text, extra = '') => `<li><a href="${rel(href)}">${esc(title)}</a>${extra}${text ? `<br><span class="muted">${esc(text)}</span>` : ''}</li>`;

function listLandmarks(c, l) {
  return `<ul class="cards">${[...c.landmarks].sort((a, b) => a.name[l].localeCompare(b.name[l], l)).map((x) => card(x.page[l], x.name[l], short(x.summary[l], 140))).join('\n')}</ul>`;
}
function listTours(c, l) {
  const t = T[l];
  return `<ul class="cards">${c.tours.map((x) => card(x.page[l], x.title[l], x.intro[l], ` · ${x.stops.length} ${t.stops}, ${km(x.walkMetres, l)}`)).join('\n')}</ul>`;
}
function listPlaces(c, l) {
  let s = '';
  for (const cat of Object.keys(CATEGORIES)) {
    const items = c.places.filter((p) => p.category === cat);
    if (!items.length) continue;
    s += `<h2>${CATEGORIES[cat].pl[l]}</h2>\n<ul class="cards">${items.map((p) => card(p.page[l], p.name[l], [p.address, p.hours ? p.hours[l][0] : ''].filter(Boolean).join(' · '))).join('\n')}</ul>\n`;
  }
  return s;
}
function listEras(c, l) {
  return `<ul class="cards">${c.eras.map((e) => card(e.page[l], e.title[l], short(e.lead[l], 160))).join('\n')}</ul>`;
}

function sectionPage(c, key, l) {
  const t = T[l];
  const intro = { landmarks: t.lmIntro, tours: t.toursIntro, places: t.placesIntro, eras: t.erasIntro }[key];
  const list = { landmarks: listLandmarks, tours: listTours, places: listPlaces, eras: listEras }[key](c, l);
  const items = { landmarks: c.landmarks.map((x) => [x.name[l], x.page[l]]), tours: c.tours.map((x) => [x.title[l], x.page[l]]), places: c.places.map((x) => [x.name[l], x.page[l]]), eras: c.eras.map((x) => [x.title[l], x.page[l]]) }[key];
  const title = `${t[key]} ${l === 'de' ? 'in' : 'in'} Coburg`;
  const body = `<h1>${esc(title)}</h1>\n<p class="lead">${esc(intro)}</p>\n${btn('/' + (l === 'en' ? '?lang=en' : ''), t.home)}\n${list}`;
  const ld = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description: intro, url: SITE + SECTIONS[key][l], inLanguage: l, about: COBURG,
    mainEntity: { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, url })) } };
  return { title, desc: short(intro), body, ld, crumbs: [[t.hub, SECTIONS.hub[l]], [t[key]]] };
}

function hubPage(c, l) {
  const t = T[l];
  const title = l === 'de' ? 'Coburg entdecken: Wahrzeichen, Touren, Museen und Parken' : 'Explore Coburg: landmarks, tours, museums and parking';
  const body = `<h1>${esc(t.hub)}</h1>
<p class="lead">${esc(c.site.description[l])}</p>
${btn('/' + (l === 'en' ? '?lang=en' : ''), t.home)}
<h2><a href="${SECTIONS.tours[l]}">${t.tours}</a></h2>
${listTours(c, l)}
<p>${l === 'de' ? 'Für Kinder gibt es außerdem die <a href="/raetselkarte/">Rätselkarte zum Ausdrucken</a>: drei Runden durch die Stadt, auch als Schatzsuche zum Kindergeburtstag. Schulklassen und Kitas gehen <a href="/schule/">mit der ganzen Klasse auf Tour</a>: mit fester Rätsel-Stufe und einem QR-Code für jede Gruppe.' : 'For children there is also a <a href="/raetselkarte/">printable riddle map</a> (in German): three rounds through the town, also as a birthday treasure hunt. School classes and nurseries can <a href="/schule/">take the whole class on a tour</a> (page in German), with a fixed riddle level and a QR code for each group.'}</p>
<h2><a href="${SECTIONS.landmarks[l]}">${t.landmarks}</a></h2>
<ul class="inline">${[...c.landmarks].sort((a, b) => a.name[l].localeCompare(b.name[l], l)).map((x) => `<li><a href="${rel(x.page[l])}">${esc(x.name[l])}</a></li>`).join('')}</ul>
<h2><a href="${SECTIONS.places[l]}">${t.places}</a></h2>
${Object.keys(CATEGORIES).map((cat) => `<p><span class="label">${CATEGORIES[cat].pl[l]}:</span> ${c.places.filter((p) => p.category === cat).map((p) => `<a href="${rel(p.page[l])}">${esc(p.name[l])}</a>`).join(' · ')}</p>`).join('\n')}
<h2><a href="${SECTIONS.eras[l]}">${t.eras}</a></h2>
${listEras(c, l)}
<h2><a href="${SECTIONS.ai[l]}">${t.ai}</a></h2>
<p>${l === 'de' ? 'MiniCoburg lässt sich auch aus ChatGPT, Claude und anderen KI-Assistenten nutzen: über einen MCP-Server und eine Textfassung aller Inhalte.' : 'MiniCoburg can also be used from ChatGPT, Claude and other AI assistants: through an MCP server and a plain-text version of all content.'} <a href="${SECTIONS.ai[l]}">${l === 'de' ? 'Mehr dazu' : 'More'}</a></p>`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description: c.site.description[l], url: SITE + SECTIONS.hub[l], inLanguage: l, about: COBURG, isPartOf: { '@id': SITE + '/#website' } },
  ];
  return { title, desc: short(c.site.description[l]), body, ld, crumbs: [] };
}

function aiPage(c, l) {
  const t = T[l];
  const de = l === 'de';
  const title = de ? 'MiniCoburg für KI-Assistenten (MCP, llms.txt)' : 'MiniCoburg for AI assistants (MCP, llms.txt)';
  const body = `<h1>${esc(t.ai)}</h1>
<p class="lead">${de
    ? 'Alles, was MiniCoburg über Coburg weiß, steht auch KI-Assistenten zur Verfügung: Wahrzeichen und ihre Geschichte, die Touren mit Erzähltext und Kinderfassung, Museen mit Öffnungszeiten und Preisen, Parkhäuser, Toiletten und die Tourist-Information. Jede Antwort enthält einen Link, der die Stelle direkt in der 3D-Karte öffnet.'
    : 'Everything MiniCoburg knows about Coburg is also available to AI assistants: landmarks and their history, the tours with narration and children’s version, museums with opening hours and prices, car parks, toilets and the tourist information. Every answer includes a link that opens the spot straight in the 3D map.'}</p>
<p>${esc(c.site.notice[l])}</p>
<h2>${de ? 'MCP-Server' : 'MCP server'}</h2>
<p>${de ? 'Adresse (Streamable HTTP, ohne Anmeldung, nur lesend):' : 'Address (Streamable HTTP, no sign-in, read-only):'}</p>
<pre><code>${SITE}/mcp</code></pre>
<p>${de
    ? 'In Claude unter Einstellungen → Konnektoren als eigenen Konnektor hinzufügen, in ChatGPT im Entwicklermodus als eigene App. Andere Programme, die MCP können, tragen die Adresse als entfernten Server (Remote MCP) ein.'
    : 'In Claude, add it under Settings → Connectors as a custom connector; in ChatGPT, as a custom app in developer mode. Other programs that speak MCP take the address as a remote MCP server.'}</p>
<p>${de ? 'Werkzeuge:' : 'Tools:'}</p>
<ul>
<li><code>search</code> – ${de ? 'Suche über Wahrzeichen, Touren, Orte und Epochen' : 'search landmarks, tours, places and eras'}</li>
<li><code>list_landmarks</code>, <code>get_landmark</code> – ${de ? 'Wahrzeichen mit Beschreibung, Geschichte, Quellen, Koordinaten, Besuchsinfos und Umgebung' : 'landmarks with description, history, sources, coordinates, visitor information and surroundings'}</li>
<li><code>list_tours</code>, <code>get_tour</code> – ${de ? 'Audio-Touren mit allen Stationen und Erzähltexten, auch in der Kinderfassung mit Rätseln, und Links zum Anhören' : 'audio tours with all stops and narration, also in the children’s version with riddles, and links to listen'}</li>
<li><code>list_places</code>, <code>get_place</code> – ${de ? 'Museen, Parkhäuser, Toiletten, Tourist-Information mit Öffnungszeiten, Preisen und Hinweisen' : 'museums, car parks, toilets, tourist information with opening hours, prices and notes'}</li>
<li><code>nearby</code> – ${de ? 'was in der Nähe eines Punkts oder Wahrzeichens liegt, etwa das nächste Parkhaus oder WC' : 'what is near a point or landmark, such as the closest car park or toilet'}</li>
<li><code>time_travel</code> – ${de ? 'Coburg um 1056, 1331, 1530, 1700 und 1900' : 'Coburg around 1056, 1331, 1530, 1700 and 1900'}</li>
</ul>
<p class="small muted">${de ? 'Der Server speichert keine Anfragen und braucht keine persönlichen Daten.' : 'The server stores no requests and needs no personal data.'} <a href="/datenschutz.html">${t.privacy}</a></p>
<h2>${de ? 'Textfassung' : 'Plain text'}</h2>
<ul>
<li><a href="/llms.txt">llms.txt</a> – ${de ? 'Überblick mit Links (Format nach llmstxt.org)' : 'overview with links (llmstxt.org format)'}</li>
<li><a href="/llms-full.txt">llms-full.txt</a> – ${de ? 'alle Texte auf Deutsch und Englisch in einer Datei' : 'all texts in German and English in one file'}</li>
<li><a href="/data/content.json">content.json</a> – ${de ? 'dieselben Inhalte als strukturierte Daten' : 'the same content as structured data'}</li>
</ul>
<h2 id="lizenz">${de ? 'Lizenz' : 'Licence'}</h2>
<p>${de ? 'Die Texte stehen unter' : 'The texts are licensed under'} <a href="${LICENSE.url}">CC BY 4.0</a>. ${de ? 'Namensnennung:' : 'Attribution:'} <em>${esc(LICENSE.attribution)}</em>. ${de ? 'Geodaten und Fahrplan haben eigene Lizenzen:' : 'Geodata and timetable have their own licences:'} ${esc(LICENSE.third)}.</p>
<h2 id="audio">${de ? 'Audios und Sprecherstimme' : 'Recordings and narrator’s voice'}</h2>
<p>${esc(LICENSE.audio[l])}</p>`;
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, url: SITE + SECTIONS.ai[l], inLanguage: l, isPartOf: { '@id': SITE + '/#website' } };
  return { title, desc: short(de ? 'MiniCoburg aus ChatGPT, Claude und anderen KI-Assistenten nutzen: MCP-Server, llms.txt und Textfassung aller Inhalte über Coburg.' : 'Use MiniCoburg from ChatGPT, Claude and other AI assistants: MCP server, llms.txt and a plain-text version of all content about Coburg.'), body, ld, crumbs: [[t.hub, SECTIONS.hub[l]], [t.ai]] };
}

function newsPage(c, l) {
  const t = T[l];
  const de = l === 'de';
  const title = de ? 'Was ist neu in MiniCoburg' : 'What’s new in MiniCoburg';
  const day = (iso) => new Intl.DateTimeFormat(de ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
  const lmPage = new Map(c.landmarks.map((x) => [x.id, x.page[l]]));
  const item = (it) => {
    const text = esc(it[l] || it.de);
    const href = it.go && it.go.startsWith('lm:') ? lmPage.get(it.go.slice(3)) : null;
    return `<li>${text}${href ? ` <a href="${rel(href)}">${de ? 'Zum Wahrzeichen' : 'To the landmark'}</a>` : ''}</li>`;
  };
  const body = `<h1>${esc(t.news)}</h1>
<p class="lead">${de ? 'Was in MiniCoburg, der 3D-Karte von Coburg, dazugekommen ist, das Neueste zuerst.' : 'What has been added to MiniCoburg, the 3D map of Coburg, newest first.'}</p>
${btn('/' + (l === 'en' ? '?lang=en' : ''), t.home)}
${CHANGES.map((d) => `<h2 id="d${d.date}"><time datetime="${d.date}">${day(d.date)}</time></h2>
<ul>
${d.items.map(item).join('\n')}
</ul>`).join('\n')}`;
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, url: SITE + SECTIONS.news[l], inLanguage: l, dateModified: CHANGES[0].date, isPartOf: { '@id': SITE + '/#website' } };
  return { title, desc: short(CHANGES[0].items.map((it) => it[l] || it.de).join(' ')), body, ld, crumbs: [[t.hub, SECTIONS.hub[l]], [t.news]] };
}

// ------------------------------------------------------------------ text files for AI
function llmsTxt(c) {
  const L = (x, title, note) => `- [${title}](${x})${note ? `: ${note}` : ''}`;
  return `# MiniCoburg

> ${c.site.description.en}

MiniCoburg (https://minicoburg.de) is made by Tobias Wilhelm in Coburg, Germany. ${c.site.notice.en} It is not an official source of the town; for official information see https://www.coburg.de. Texts are licensed CC BY 4.0 (attribution: "${LICENSE.attribution}"). German pages live at the site root, English pages under /en/. Links of the form https://minicoburg.de/#<id> open a landmark, tour (#tour-<id>), place (#poi-<id>) or era (#zeit-<year>) directly in the 3D map; add ?lang=en before the # for English.

Deutsch: ${c.site.description.de} ${c.site.notice.de}

An MCP server (Streamable HTTP, read-only, no sign-in) answers questions about landmarks, tours, opening hours, parking and toilets: ${c.site.mcp}

Audio recordings (narrator's voice): ${LICENSE.audio.en}

## Overview

${L(SITE + SECTIONS.hub.en, 'Explore Coburg (English)', 'all landmarks, tours, places and eras')}
${L(SITE + SECTIONS.hub.de, 'Coburg entdecken (Deutsch)')}
${L(SITE + '/llms-full.txt', 'Full text', 'every text of MiniCoburg in German and English in one file')}
${L(SITE + '/data/content.json', 'Structured content (JSON)', 'the same content as data, with coordinates and map links')}
${L(SITE + SECTIONS.ai.en, 'MCP server and AI access', 'how to connect, tools, licence')}
${L(SITE + '/raetselkarte/', 'Printable riddle map for children (German)', 'three rounds through the town on paper, also as a birthday treasure hunt; the code word earns a certificate in the app')}
${L(SITE + '/schule/', 'Class tours for schools and nurseries (German)', 'teachers pick a kids tour and riddle level and print a QR code per group; the groups’ devices show a result card at the end')}

## Tours

${c.tours.map((x) => L(x.page.en, x.title.en, `${x.intro.en} ${x.stops.length} stops, about ${km(x.walkMetres, 'en')}. German: ${x.page.de}`)).join('\n')}

## Landmarks

${c.landmarks.map((x) => L(x.page.en, x.name.en, short(x.summary.en, 160))).join('\n')}

## Places (museums, parking, toilets, tourist information)

${c.places.map((x) => L(x.page.en, x.name.en, [CATEGORIES[x.category].en, x.address, x.hours ? x.hours.en.join('; ') : ''].filter(Boolean).join(' · '))).join('\n')}

## Time travel

${c.eras.map((x) => L(x.page.en, x.title.en, short(x.lead.en, 160))).join('\n')}

## Optional

${L(SITE + '/', '3D map', 'the interactive map itself (needs WebGL)')}
${L('https://github.com/tobwil/lowpoly-coburg', 'Source code', 'Apache 2.0')}
${L(SITE + '/impressum.html', 'Imprint (German)')}
${L(SITE + '/datenschutz.html', 'Privacy policy (German)')}
`;
}

function llmsFull(c) {
  const out = [];
  const p = (...a) => out.push(...a);
  p('# MiniCoburg – full text / Volltext', '', `Source: ${SITE} · Licence: ${LICENSE.attribution} · Updated: ${c.updated}`, '', `Audio: ${LICENSE.audio.en}`, '', c.site.description.en, c.site.notice.en, '', c.site.description.de, c.site.notice.de, '');
  for (const l of LANGS) {
    const t = T[l];
    p(`# ${l === 'de' ? 'Deutsch' : 'English'}`, '');
    p(`## ${t.landmarks}`, '');
    for (const x of c.landmarks) {
      p(`### ${x.name[l]}`, '', `${x.page[l]} · 3D: ${x.map[l]}${x.lat != null ? ` · ${x.lat}, ${x.lon}` : ''}`, '', x.summary[l], '');
      if (x.history[l]) p(x.history[l], '');
      for (const id of x.places) { const pl = c.places.find((y) => y.id === id); if (pl && pl.hours) p(`${t.hours} (${pl.name[l]}): ${pl.hours[l].join('; ')}`, ''); }
      if (x.sources.length) p(`${t.sources}: ${x.sources.map((s) => `${s.title} <${s.url}>`).join(', ')}`, '');
    }
    p(`## ${t.tours}`, '');
    for (const x of c.tours) {
      p(`### ${x.title[l]}`, '', `${x.page[l]} · 3D: ${x.map[l]} · ${x.stops.length} ${t.stops}, ${km(x.walkMetres, l)}`, '', x.intro[l], '');
      for (const s of x.stops) p(`${s.n}. ${s.name[l]}: ${s.text[l]}`, '');
      if (x.kids) {
        p(`#### ${t.kids}: ${x.kids.title[l]}`, '', x.kids.intro[l], '');
        for (const s of x.stops) if (s.kids) {
          const q = s.kids.quiz[l];
          p(`${s.n}. ${s.name[l]}: ${s.kids.text[l]}${q.question ? ` ${t.quiz}: ${q.question} (${q.options.join(' / ')}) ${t.solution}: ${q.answer}` : ''}`, '');
        }
      }
    }
    p(`## ${t.places}`, '');
    for (const x of c.places) {
      p(`### ${x.name[l]} (${CATEGORIES[x.category][l]})`, '', `${x.page[l]} · 3D: ${x.map[l]} · ${x.lat}, ${x.lon}`, '', `${t.address}: ${x.address}`);
      if (x.hours) p(`${t.hours}: ${x.hours[l].join('; ')}`);
      if (x.price) p(`${t.price}: ${x.price[l]}`);
      if (x.note) p(x.note[l]);
      if (x.capacity) p(`${t.capacity}: ${x.capacity}`);
      if (x.phone) p(`${t.phone}: ${x.phone}`);
      if (x.website) p(`${t.web}: ${x.website}`);
      p('');
    }
    p(`## ${t.eras}`, '');
    for (const x of c.eras) p(`### ${x.title[l]}`, '', `${x.page[l]} · 3D: ${x.map[l]}`, '', x.lead[l], '', ...x.items[l].map((s) => `- ${s}`), '');
  }
  return out.join('\n');
}

const ROBOTS_AI = [
  // assistants that fetch a page because a person asked, AI search indexes, and model training: all welcome for the
  // texts (CC BY 4.0). The recordings of the narrator's voice are not (LICENSE-CONTENT.md), hence /audio/ for everyone.
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai', 'PerplexityBot',
  'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Amazonbot', 'meta-externalagent', 'DuckAssistBot', 'MistralAI-User', 'CCBot', 'cohere-ai',
];
function robotsTxt() {
  const rules = 'Allow: /\nDisallow: /audio/\nDisallow: /api/';
  return `# MiniCoburg – ${SITE}
# Search engines and AI assistants are welcome. Texts: CC BY 4.0 (${LICENSE.attribution}).
# The voice recordings under /audio/ are not licensed for crawling, training or reuse (all rights reserved).
# Overview for language models: ${SITE}/llms.txt · MCP server: ${SITE}/mcp

User-agent: *
${rules}

${ROBOTS_AI.map((a) => `User-agent: ${a}`).join('\n')}
${rules}

Sitemap: ${SITE}/sitemap.xml
`;
}

function sitemap(pairs, updated) {
  const url = (loc, de, en, prio) => `  <url>
    <loc>${loc}</loc>
    <lastmod>${updated}</lastmod>
    <xhtml:link rel="alternate" hreflang="de" href="${de}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${en}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${de}"/>
    <priority>${prio}</priority>
  </url>`;
  const rows = [`  <url>\n    <loc>${SITE}/</loc>\n    <lastmod>${updated}</lastmod>\n    <priority>1.0</priority>\n  </url>`];
  // the teacher page for class tours (schule/index.html) and the printable riddle maps (public/raetselkarte/, German only)
  rows.push(`  <url>\n    <loc>${SITE}/schule/</loc>\n    <lastmod>${updated}</lastmod>\n    <priority>0.7</priority>\n  </url>`);
  for (const p of ['', 'klein.html', 'gross.html', 'veste.html']) rows.push(`  <url>\n    <loc>${SITE}/raetselkarte/${p}</loc>\n    <lastmod>${updated}</lastmod>\n    <priority>${p ? '0.5' : '0.7'}</priority>\n  </url>`);
  for (const [de, en, prio] of pairs) { rows.push(url(de, de, en, prio)); rows.push(url(en, de, en, prio)); }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${rows.join('\n')}
</urlset>
`;
}

// ------------------------------------------------------------------ write everything
/** writes the pages and files into dist; returns the number of HTML pages */
export function writeSeoPages(dist) {
  const c = loadContent(dist);
  if (!c) { console.warn('seo pages: no data/meta.json, skipped'); return 0; }
  const write = (rel_, text) => {
    const f = path.join(dist, rel_.replace(/^\//, ''), rel_.endsWith('/') ? 'index.html' : '');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  };
  const pairs = [];
  let n = 0;
  const emit = (urls, build, prio) => {
    for (const l of LANGS) {
      const pg = build(l);
      const url = urls[l], alt = urls[l === 'de' ? 'en' : 'de'];
      write(url.replace(SITE, ''), frame({ lang: l, url, alt, ...pg }));
      n++;
    }
    pairs.push([urls.de, urls.en, prio]);
  };
  const abs = (k) => ({ de: SITE + SECTIONS[k].de, en: SITE + SECTIONS[k].en });
  emit(abs('hub'), (l) => hubPage(c, l), '0.9');
  for (const k of ['landmarks', 'tours', 'places', 'eras']) emit(abs(k), (l) => sectionPage(c, k, l), '0.8');
  for (const x of c.tours) emit(x.page, (l) => tourPage(c, x, l), '0.8');
  for (const x of c.landmarks) emit(x.page, (l) => landmarkPage(c, x, l), '0.7');
  for (const x of c.places) emit(x.page, (l) => placePage(c, x, l), '0.6');
  for (const x of c.eras) emit(x.page, (l) => eraPage(c, x, l), '0.5');
  emit(abs('ai'), (l) => aiPage(c, l), '0.4');
  emit(abs('news'), (l) => newsPage(c, l), '0.4');

  fs.writeFileSync(path.join(dist, 'sitemap.xml'), sitemap(pairs, c.updated));
  fs.writeFileSync(path.join(dist, 'robots.txt'), robotsTxt());
  fs.writeFileSync(path.join(dist, 'llms.txt'), llmsTxt(c));
  fs.writeFileSync(path.join(dist, 'llms-full.txt'), llmsFull(c));
  fs.writeFileSync(path.join(dist, 'data', 'content.json'), JSON.stringify(c));
  const wk = path.join(dist, '.well-known');
  fs.mkdirSync(wk, { recursive: true });
  fs.writeFileSync(path.join(wk, 'ai-catalog.json'), JSON.stringify({
    specVersion: '1.0',
    entries: [{ identifier: 'urn:air:minicoburg.de:mcp:minicoburg', type: 'application/mcp-server-card+json', url: SITE + '/mcp/server-card' }],
  }, null, 2) + '\n');
  // TDM reservation (W3C TDMRep, § 44b UrhG): text and data mining of the voice recordings is not allowed
  fs.writeFileSync(path.join(wk, 'tdmrep.json'), JSON.stringify([
    { location: '/audio/*', 'tdm-reservation': 1 },
    { location: '/*', 'tdm-reservation': 0 },
  ], null, 2) + '\n');
  return n;
}

// CLI: node scripts/seo-pages.mjs [dist]
if (import.meta.url === `file://${process.argv[1]}`) {
  const n = writeSeoPages(path.resolve(process.argv[2] || 'dist'));
  console.log(`seo pages: ${n}`);
}
