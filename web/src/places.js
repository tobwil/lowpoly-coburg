// Visitor views: landmark cards, points of interest with filters and a getting-here section (parking, train, bus).
import { track } from './analytics.js';
import { t, pick, lang } from './i18n.js';
import { h, ico, paragraphs, extLink } from './sheet.js';
import { existsIn, TODAY } from './timetravel.js';
import { isOpen, formatOh } from './oh.js';

export const ICON = { museum: '🏛', parking: 'P', toilets: 'WC', info: 'i' };
const COLOR = { museum: '#8a5a9e', parking: '#2f5f9f', toilets: '#4f7a43', info: '#b4513a' };

export function lmName(lm) {
  return (lang === 'en' && lm.info && lm.info.en && lm.info.en.n) || lm.name;
}
// short form for map labels: drop the explanatory gloss in brackets
export function lmLabel(lm) {
  return lmName(lm).replace(/\s*\(.*\)\s*$/, '');
}

function navLink(ll) {
  return extLink(`https://www.google.com/maps/dir/?api=1&destination=${ll[0]},${ll[1]}`, '➜ ' + t('navigate'), 'btn');
}

function fmtDate(iso) {
  const d = new Date(iso + 'T12:00:00Z');
  return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function hoursBlock(p, now) {
  const sec = h('div', { class: 'sec' });
  const lines = p.hrs ? pick(p.hrs) : p.oh ? formatOh(p.oh, t) : null;
  if (!lines && !p.ohu) return null;
  const open = p.oh ? isOpen(p.oh, now) : null;
  sec.append(h('h3', null, t('hours'), ' ', open === null ? null : h('span', { class: 'badge ' + (open ? 'open' : 'closed'), text: t(open ? 'openNow' : 'closedNow') })));
  if (lines) sec.append(h('ul', { class: 'lines' }, lines.map((l) => h('li', { text: l }))));
  if (!lines && p.ohu) sec.append(extLink(p.ohu, t('hours') + ' ↗'));
  return sec;
}

/** Details of a point of interest */
export function poiView(app, p) {
  return {
    key: 'poi',
    item: p,
    peek: true,
    title: () => p.n,
    share: () => ({ kind: 'poi', id: p.id, name: p.n }),
    render(body) {
      const now = app.berlinNow();
      const kind = t('one_' + p.c);
      const head = h('div', { class: 'sec' },
        h('div', { class: 'muted' }, ico(ICON[p.c]), ' · ' + kind));
      if (p.a) head.append(h('div', { text: p.a }));
      body.append(head);
      const hb = hoursBlock(p, now);
      if (hb) body.append(hb);
      if (p.price) body.append(h('div', { class: 'sec' }, h('h3', { text: t(p.c === 'parking' ? 'rates' : 'prices') }), h('div', { text: pick(p.price) })));
      if (p.note) body.append(h('div', { class: 'sec', text: pick(p.note) }));
      if (p.c === 'parking') {
        const live = app.parking.get(p);
        const sec = h('div', { class: 'sec' });
        if (p.cap) sec.append(h('div', { text: t('capacity', { n: p.cap }) }));
        if (live) sec.append(h('div', null, h('span', { class: 'badge open', text: t('free', { n: live.free }) })));
        else sec.append(h('div', { class: 'muted small', text: t('parkingNoLive') }));
        if (p.fee) sec.append(h('div', { class: 'muted', text: p.fee === 'no' ? t('noFee') : t('fee') }));
        body.append(sec);
      }
      const acts = h('div', { class: 'actions' });
      if (p.t) acts.append(extLink(pick(p.t), t('tickets') + ' ↗', 'btn primary'));
      if (p.w) acts.append(extLink(p.w, t('website') + ' ↗', 'btn'));
      if (p.ph) acts.append(h('a', { class: 'btn', href: 'tel:' + p.ph.replace(/[^\d+]/g, '') }, ico('☎'), ' ' + p.ph));
      if (p.ll) acts.append(navLink(p.ll));
      body.append(h('div', { class: 'sec' }, acts));
      const extra = [];
      if (p.wc) extra.push(p.wc === 'yes' ? t('wheelchair') : p.wc === 'limited' ? t('wcLimited') : p.wc === 'no' ? t('wcNo') : null);
      if (p.op) extra.push(p.op);
      const foot = h('div', { class: 'sec small muted' }, extra.filter(Boolean).join(' · '));
      if (p.lm && app.lmByName.get(p.lm)) {
        const lm = app.lmByName.get(p.lm);
        foot.prepend(h('p', { style: 'margin:0 0 6px' }, h('button', { class: 'btn', on: { click: () => app.showLandmark(lm, { push: true }) }, text: t('moreAbout') })));
      }
      foot.append(h('div', { text: p.chk ? t('checked', { d: fmtDate(p.chk) }) : 'OpenStreetMap (ODbL)' }));
      body.append(foot);
    },
  };
}

const AUDIO_BASE = import.meta.env.BASE_URL;

/**
 * Reads a landmark card aloud (recorded with tts.py, the same voice as the tours). One recording at a time:
 * it pauses the tour narration, and a tour that starts speaking stops it (TourPlayer.speak).
 */
export class LandmarkVoice {
  constructor(app) {
    this.app = app;
    this.audio = new Audio();
    this.audio.preload = 'none';
    this.lm = null; // landmark of the loaded recording, kept while paused to resume there
    this.lang = null;
    this.playing = false;
    this.audio.onended = () => { this.lm = null; this.playing = false; this.redraw(); };
  }

  recording(lm) { return (lm.info && lm.info.a && lm.info.a[lang]) || null; }

  isPlaying(lm) { return this.playing && this.lm === lm; }

  toggle(lm) {
    if (this.isPlaying(lm)) { this.audio.pause(); this.playing = false; this.redraw(); return; }
    const rec = this.recording(lm);
    if (!rec) return;
    if (this.lm !== lm || this.lang !== lang) {
      this.audio.src = AUDIO_BASE + rec.f;
      this.lm = lm;
      this.lang = lang;
    }
    if (this.app.tourPlayer) this.app.tourPlayer.pauseSpeech();
    if (!this.audio.currentTime || this.audio.ended) track('Vorlesen', { was: 'Wahrzeichen', id: lm.id });
    this.playing = true;
    this.audio.play().catch(() => { this.playing = false; this.redraw(); });
    this.redraw();
  }

  stop() {
    this.audio.pause();
    this.lm = null;
    this.playing = false;
  }

  redraw() {
    const v = this.app.sheet.current;
    if (v && v.key === 'landmark') this.app.sheet.render();
  }
}

function mmss(d) {
  const s = Math.round(d);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Landmark card: description, history, visit block (hours, tickets), sources */
export function landmarkView(app, lm) {
  const voice = app.lmVoice;
  // another landmark opens: the one being read stops
  if (voice && voice.lm && voice.lm !== lm) voice.stop();
  return {
    key: 'landmark',
    item: lm,
    peek: true, // phones: open half high, the map stays in view
    title: () => lmName(lm),
    share: () => ({ kind: 'lm', id: lm.id, name: lmName(lm) }),
    onClose() { if (voice && voice.lm === lm) voice.stop(); },
    render(body) {
      const info = lm.info;
      const loc = lang === 'en' && info && info.en ? info.en : info;
      // switching the language stops the recording in the old one
      if (voice && voice.lm === lm && voice.lang !== lang) voice.stop();
      const rec = voice && voice.recording(lm);
      if (rec) {
        const on = voice.isPlaying(lm);
        body.append(h('div', { class: 'sec lmvoice' },
          h('button', { class: 'btn', 'data-fk': 'lmspeak', on: { click: () => voice.toggle(lm) } },
            ...(on ? [ico('❚❚'), ' ' + t('pause')] : [ico('🔊'), ' ' + t('listen') + ' ' + mmss(rec.d)]))));
      }
      const prose = h('div', { class: 'sec prose' });
      if (!(loc && loc.x)) prose.append(h('p', { text: t('noInfo') }));
      else {
        if (lang === 'en' && lmName(lm) !== lm.name) prose.append(h('p', { class: 'muted small', style: 'font-family:inherit', text: lm.name }));
        prose.append(...paragraphs(loc.x));
        if (loc.h) prose.append(h('h3', { style: 'font: bold 13px ui-monospace, monospace; color: var(--accent); margin: 0.9em 0 0.4em', text: t('history') }), ...paragraphs(loc.h));
      }
      body.append(prose);
      const visit = app.pois.find((p) => p.lm === lm.name);
      if (visit) {
        const sec = h('div', { class: 'sec' }, h('h3', { text: t('visit') }));
        const lines = visit.hrs ? pick(visit.hrs) : null;
        if (lines) sec.append(h('ul', { class: 'lines' }, lines.map((l) => h('li', { text: l }))));
        if (visit.price) sec.append(h('p', { style: 'margin:6px 0 0', text: pick(visit.price) }));
        const acts = h('div', { class: 'actions', style: 'margin-top:8px' });
        if (visit.t) acts.append(extLink(pick(visit.t), t('tickets') + ' ↗', 'btn primary'));
        sec.append(acts);
        if (visit.chk) sec.append(h('p', { class: 'small muted', style: 'margin:6px 0 0', text: t('checked', { d: fmtDate(visit.chk) }) }));
        body.append(sec);
      }
      if (lm.ll) body.append(h('div', { class: 'sec' }, h('div', { class: 'actions' }, navLink(lm.ll))));
      if (info && info.s && info.s.length) {
        const src = h('div', { class: 'sec small muted' }, t('sources'));
        info.s.forEach(([label, url], i) => src.append(i ? ' · ' : '', extLink(url, label)));
        if (rec) src.append(h('div', { style: 'margin-top:4px', text: t('voiceCredit') }));
        body.append(src);
      } else if (rec) body.append(h('div', { class: 'sec small muted', text: t('voiceCredit') }));
    },
  };
}

/** Points of interest with category filters; active categories also show as icons on the map */
export function placesView(app) {
  return {
    key: 'places',
    title: () => t('places'),
    render(body) {
      // search over everything: landmarks, places, tours and districts; the rest of the view hides while it is used
      const results = h('div', { id: 'searchResults' });
      const rest = h('div');
      const input = h('input', {
        type: 'search', id: 'placesSearch', 'data-fk': 'search', autocomplete: 'off', enterkeyhint: 'search',
        placeholder: t('searchPh'), 'aria-label': t('searchLabel'), 'aria-controls': 'searchResults',
        on: { input: (e) => { app.placesQuery = e.target.value; update(true); } },
      });
      input.value = app.placesQuery || '';
      let said = 0;
      const update = (speak) => {
        const q = (app.placesQuery || '').trim();
        rest.hidden = !!q;
        results.replaceChildren();
        if (!q) return;
        const found = search(app, q);
        const ul = h('ul', { class: 'list' });
        for (const r of found.slice(0, 40)) {
          ul.append(h('li', null, h('button', { on: { click: () => { track('Suche', { ziel: r.id }); r.go(); } } }, // the chosen result, never the typed text
            h('span', { class: 'nm' }, r.icon ? ico(r.icon + ' ') : null, r.name),
            h('span', { class: 'rt', text: r.kind }),
            r.sub ? h('span', { class: 'sub', text: r.sub }) : null)));
        }
        if (!found.length) ul.append(h('li', { class: 'empty', text: t('searchNone') }));
        results.append(ul);
        if (speak) {
          clearTimeout(said);
          said = setTimeout(() => app.sheet.announce(t('searchCount', { n: found.length })), 700);
        }
      };
      body.append(h('div', { class: 'sec searchsec' }, input), results, rest);
      update(false);

      // the main landmarks as shortcuts, like the place categories below
      const quick = QUICK.map((n) => app.lmByName.get(n)).filter((lm) => lm && existsIn(lm, app.year));
      const lmChips = h('div', { class: 'chips scroll' });
      for (const lm of quick) lmChips.append(h('button', { class: 'chip', on: { click: () => app.showLandmark(lm, { push: true }) }, text: lmLabel(lm) }));
      lmChips.append(h('button', { class: 'chip more', 'aria-label': t('lmListBtn'), on: { click: () => app.sheet.show(landmarksView(app)) } }, t('allLandmarks'), ico(' →')));
      rest.append(h('div', { class: 'sec' }, h('h3', { text: t('landmarks') }), lmChips));
      body = rest;
      // buses and trains live: which line is where right now (opening a list shows them on the map)
      if (app.year === TODAY) {
        const entry = (mode, icon, name, sub) => {
          const n = app.vehicleCount(mode);
          return h('li', null, h('button', { on: { click: () => app.openVehicles(mode, true) } },
            h('span', { class: 'nm' }, ico(icon), ' ' + t(name)),
            n == null ? null : h('span', { class: 'rt', text: t('busesLiveCount', { n }) }),
            h('span', { class: 'sub', text: t(sub) })));
        };
        rest.append(h('ul', { class: 'list livebus' }, entry('bus', '🚌', 'busesLive', 'busesLiveSub'), entry('train', '🚆', 'trainsLive', 'trainsLiveSub')));
      }
      body.append(arrivalSection(app));
      const counts = {};
      for (const p of app.pois) counts[p.c] = (counts[p.c] || 0) + 1;
      const chips = h('div', { class: 'chips' });
      for (const c of app.poiCats) {
        chips.append(h('button', {
          class: 'chip', 'aria-pressed': String(app.activeCats.has(c)),
          on: { click: () => { app.toggleCat(c); app.sheet.render(); } },
        }, h('span', { text: ICON[c], style: `color:${COLOR[c]}`, 'aria-hidden': 'true' }), t('cat_' + c), h('span', { class: 'n', text: counts[c] || 0 })));
      }
      body.append(h('div', { class: 'sec' }, h('p', { class: 'muted small', style: 'margin:0 0 8px', text: t('filterHint') }), chips));
      const here = app.here();
      if (app.loc && app.loc.hasFix) body.append(h('div', { class: 'sec small', style: 'color:#2f6fd0' }, ico('📍'), ' ' + t('fromYou')));
      const now = app.berlinNow();
      const items = app.pois.filter((p) => app.activeCats.has(p.c))
        .map((p) => ({ p, d: Math.hypot(p.x - here.x, p.z - here.z) }))
        .sort((a, b) => a.d - b.d);
      const ul = h('ul', { class: 'list' });
      for (const { p, d } of items.slice(0, 200)) {
        const open = p.oh ? isOpen(p.oh, now) : null;
        const sub = [t('one_' + p.c), p.a, open === null ? null : t(open ? 'openNow' : 'closedNow')].filter(Boolean).join(' · ');
        ul.append(h('li', null, h('button', { on: { click: () => app.showPoi(p, { push: true }) } },
          h('span', { class: 'nm' }, ico(ICON[p.c]), ' ' + p.n),
          h('span', { class: 'rt', text: d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km` }),
          h('span', { class: 'sub', text: sub }))));
      }
      if (!items.length) ul.append(h('li', { class: 'empty', text: t('filterHint') }));
      body.append(ul);
    },
  };
}

// shortcuts at the top of the places view, in this order (names as in meta.json)
const QUICK = ['Veste Coburg', 'Schloss Ehrenburg', 'Marktplatz', 'St. Moriz', 'Rathaus', 'Landestheater', 'Spitaltor', 'Gurken-Alex-Brunnen', 'Arkaden', 'Schloss Callenberg'];

// lower case without accents, so that "furstenbau" finds "Fürstenbau" and "strasse" finds "Straße"
const fold = (s) => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** everything whose name matches: landmarks, points of interest, tours, districts; best matches first */
function search(app, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  const score = (...names) => {
    let best = -1;
    for (const n of names) {
      const f = fold(n);
      if (!f || !words.every((w) => f.includes(w))) continue;
      const s = f.startsWith(words[0]) ? 3 : new RegExp('(^|[\\s\\-(])' + words[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(f) ? 2 : 1;
      best = Math.max(best, s);
    }
    return best;
  };
  const out = [];
  for (const lm of app.landmarks) {
    if (!existsIn(lm, app.year)) continue;
    const s = score(lm.name, lmName(lm));
    if (s >= 0) out.push({ s, name: lmName(lm), kind: t('one_landmark'), id: 'Wahrzeichen ' + lm.id, go: () => app.showLandmark(lm, { push: true }) });
  }
  for (const p of app.pois) {
    const s = score(p.n, p.a);
    if (s >= 0) out.push({ s: s - 0.5, name: p.n, icon: ICON[p.c], kind: t('one_' + p.c), sub: p.a, id: 'Ort ' + p.id, go: () => app.showPoi(p, { push: true }) });
  }
  for (const tour of app.tours) {
    const tx = pick(tour);
    const s = score(tx.title, tour.de && tour.de.title, tour.en && tour.en.title);
    if (s >= 0) out.push({ s, name: tx.title, kind: t('one_tour'), id: 'Tour ' + tour.id, go: () => app.startTour(tour, 0, { push: true }) });
  }
  for (const pl of app.districts || []) {
    const s = score(pl.name);
    if (s >= 0) out.push({ s: s - 1, name: pl.name, kind: t('one_district'), id: 'Stadtteil ' + pl.name, go: () => { app.sheet.dismiss(); app.flyTo(pl, 700); } });
  }
  return out.sort((a, b) => b.s - a.s || a.name.localeCompare(b.name, 'de'));
}

/**
 * Getting here & parking, a collapsible section at the top of the places view:
 * car parks (with live free spaces once a feed exists), train, bus, tourist info.
 * Whether it is open lives in app.arrivalOpen, so redraws (filters, language, live data) keep it.
 */
function arrivalSection(app) {
  const sec = h('details', { class: 'arr', id: 'arrival', open: !!app.arrivalOpen });
  sec.addEventListener('toggle', () => { app.arrivalOpen = sec.open; });
  sec.append(h('summary', null,
    h('span', { class: 'ttl', text: t('arrivalSec') }),
    h('span', { class: 'sub', text: t('arrivalSub') })));
  const garages = app.pois.filter((p) => p.c === 'parking');
  const car = h('div', { class: 'sec' }, h('h3', { text: t('arrivalCar') }));
  const stamp = app.parking.stamp();
  car.append(h('p', { class: 'small muted', style: 'margin:0', text: stamp ? t('parkingLive', { t: stamp }) : t('parkingNoLive') }));
  sec.append(car);
  const ul = h('ul', { class: 'list' });
  for (const p of garages.sort((a, b) => (+b.cap || 0) - (+a.cap || 0) || a.n.localeCompare(b.n))) {
    const live = app.parking.get(p);
    ul.append(h('li', null, h('button', { on: { click: () => app.showPoi(p, { push: true }) } },
      h('span', { class: 'nm' }, ico('P'), ' ' + p.n),
      h('span', { class: 'rt', text: live ? t('free', { n: live.free }) : p.cap ? t('capacity', { n: p.cap }) : '' }))));
  }
  sec.append(ul);
  const hbf = app.lmByName.get('Bahnhof Coburg');
  sec.append(h('div', { class: 'sec' },
    h('h3', { text: t('arrivalTrain') }),
    h('p', { style: 'margin:0 0 8px', text: t('trainText') }),
    h('p', { style: 'margin:0 0 8px', text: t('busText') }),
    h('div', { class: 'actions' },
      hbf && h('button', { class: 'btn', on: { click: () => app.showLandmark(hbf, { push: true }) }, text: t('station') }),
      h('button', { class: 'btn', on: { click: () => app.openVehicles('train', true) }, text: t('trainsNow') }),
      h('button', { class: 'btn', on: { click: () => app.openVehicles('bus', true) }, text: t('busesNow') }))));
  const ti = app.pois.find((p) => p.id === 'tourist-information-coburg');
  if (ti) {
    sec.append(h('div', { class: 'sec' }, h('h3', { text: t('arrivalInfo') }),
      h('div', { class: 'actions' }, h('button', { class: 'btn', on: { click: () => app.showPoi(ti, { push: true }) } }, ico('i'), ' ' + ti.n))));
  }
  return sec;
}

/** All landmarks as a list: the same content as the signs on the 3D map, for screen readers and keyboard use */
export function landmarksView(app) {
  return {
    key: 'landmarks',
    title: () => t('landmarks'),
    render(body) {
      body.append(h('div', { class: 'sec muted small', text: t('lmListIntro') }));
      const items = app.landmarks.filter((lm) => existsIn(lm, app.year))
        .sort((a, b) => lmName(a).localeCompare(lmName(b), lang === 'en' ? 'en' : 'de'));
      const ul = h('ul', { class: 'list' });
      for (const lm of items) {
        const visit = app.pois.find((p) => p.lm === lm.name);
        ul.append(h('li', null, h('button', { on: { click: () => app.showLandmark(lm, { push: true }) } },
          h('span', { class: 'nm', text: lmName(lm) }),
          visit ? h('span', { class: 'rt', text: t('one_' + visit.c) }) : null)));
      }
      body.append(ul);
    },
  };
}

export function poiColor(c) { return COLOR[c]; }

/**
 * Live parking occupancy. Reads /api/parking (Netlify function), which returns
 * { t, garages: { <poi id or name>: { free, total } } } once a data feed is configured; until then it is empty.
 */
export class Parking {
  constructor() { this.data = null; }
  async poll() {
    try {
      const res = await fetch(new URL('api/parking', location.href), { cache: 'no-store' });
      if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) throw new Error(String(res.status));
      const d = await res.json();
      this.data = d && d.garages && Object.keys(d.garages).length ? d : null;
      setTimeout(() => this.poll(), 120000);
    } catch {
      setTimeout(() => this.poll(), 900000);
    }
  }
  get(p) {
    if (!this.data) return null;
    return this.data.garages[p.id] || this.data.garages[p.n] || null;
  }
  stamp() {
    return this.data && this.data.t ? new Date(this.data.t * 1000).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
  }
}
