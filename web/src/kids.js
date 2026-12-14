// Kindermodus: the tours told by Hannes, the (made-up) watchman of the Spitaltor, with a riddle and a badge per stop.
// Texts come from pipeline/tours_kids.json (tour.kids, stop.kids). Badges are kept in localStorage only.
import { t, pick, lang } from './i18n.js';
import { drawSignature, drawSeal } from './signature.js';
import { track } from './analytics.js';
import { h, ico } from './sheet.js';
import { lmName } from './places.js';
import { imageFile, sendImage, canShareFiles, linkFor } from './share.js';
import { stopDistance } from './tours.js';

const K_ON = 'coburg-kids', K_BADGES = 'coburg-badges', K_NAME = 'coburg-kidname', K_MARKS = 'coburg-badge-marks';
// number of stops per tour when its badges were last stored, and the special certificates won so far
const K_LAYOUT = 'coburg-badge-layout', K_TIERS = 'coburg-tiers';
// a badge counts as won "on the spot" when the riddle is solved this close to the stop (with location on)
const ON_SITE_M = 60;

function load(key) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* storage unavailable */ } }

let on = load(K_ON) === '1';
// read again each time, so another tab (or a reset) is picked up
function readBadges() { try { return JSON.parse(load(K_BADGES) || '{}') || {}; } catch { return {}; } }
// marks per stop ("tour/i"): "w" a wrong answer was given (no star for that tour), "o" solved on the spot
function readMarks() { try { return JSON.parse(load(K_MARKS) || '{}') || {}; } catch { return {}; } }
function mark(key, m) {
  const all = readMarks();
  if ((all[key] || '').includes(m)) return;
  all[key] = (all[key] || '') + m;
  save(K_MARKS, JSON.stringify(all));
}
const marked = (tour, i, m) => (readMarks()[`${tour.id}/${i}`] || '').includes(m);
const tried = new Map(); // "tour/i" → Set of wrong answers (this visit only)
let fresh = ''; // "tour/i" of a badge earned just now (pop animation once)

export function kidsOn() { return on; }
export function setKidsOn(v) { on = !!v; save(K_ON, on ? '1' : null); }
/** the tour is shown in its kids version (tours that exist only for kids always are) */
export function kidsActive(tour) { return !!(tour && tour.kids) && (on || tour.only === 'kids'); }
/** all tours with a kids version, in the order of the list */
export function kidsTours(app) { return app.tours.filter((x) => x.kids); }

function got(tour) { return readBadges()[tour.id] || {}; }
export function hasBadge(tour, i) { return !!got(tour)[i]; }
export function badgeCount(tour) { return tour.stops.filter((s, i) => s.kids && hasBadge(tour, i)).length; }
export function badgeTotal(tour) { return tour.stops.filter((s) => s.kids).length; }
export function allBadges(tour) { return badgeTotal(tour) > 0 && badgeCount(tour) === badgeTotal(tour); }
/** "Schlaukopf": every riddle of the tour solved, none of them after a wrong answer (not known for a printed round) */
export function smartTour(tour) { return !tour.paper && allBadges(tour) && tour.stops.every((s, i) => !s.kids || !marked(tour, i, 'w')); }
/** every badge of the tour won on the spot, walking the tour in Coburg */
export function onSiteTour(tour) { return allBadges(tour) && tour.stops.every((s, i) => !s.kids || marked(tour, i, 'o')); }

// ---------------------------------------------------------------- special certificates across all kids tours
// bronze after 2 finished tours (all badges), silver after 4, gold ("Meister-Türmer") after all of them;
// kids.json (content.py) adds Hannes' recorded congratulations
export const TIERS = [{ key: 'bronze', n: 2, medal: '🥉', ring: '#a0643a' }, { key: 'silber', n: 4, medal: '🥈', ring: '#8f969c' }, { key: 'gold', n: 'alle', medal: '🥇', ring: '#c9a227' }];
export function toursDone(app) { return kidsTours(app).filter(allBadges).length; }
export function tierNeed(app, tier) { return tier.n === 'alle' ? kidsTours(app).length : Math.min(tier.n, kidsTours(app).length); }
function readTiers() { try { return JSON.parse(load(K_TIERS) || '{}') || {}; } catch { return {}; } }
function keepTier(tier, n) {
  const all = readTiers();
  if (all[tier.key]) return;
  all[tier.key] = n;
  save(K_TIERS, JSON.stringify(all));
}
/** a special certificate, once won, stays won, also when tours get longer or new ones come */
export function tierWon(app, tier) {
  if (readTiers()[tier.key]) return true;
  const need = tierNeed(app, tier);
  if (toursDone(app) < need) return false;
  keepTier(tier, need);
  return true;
}
/** how many finished tours the certificate was won with */
export function tierWonWith(app, tier) { return readTiers()[tier.key] || tierNeed(app, tier); }

/**
 * Badges are stored per stop number. When a tour gets new stops ("before" in tours_kids.json: its stops
 * in the previous version; an empty list for a tour that is new), the stored badges and marks move to
 * the new numbers once, by landmark, and the special certificates won with the old tours are kept.
 */
export function migrateBadges(app) {
  let layout;
  try { layout = JSON.parse(load(K_LAYOUT) || '{}') || {}; } catch { layout = {}; }
  const tours = kidsTours(app);
  if (tours.every((x) => layout[x.id] === x.stops.length)) return;
  const badges = readBadges(), marks = readMarks();
  const oldCount = (x) => layout[x.id] ?? (x.before ? x.before.length : x.stops.length);
  // certificates won with the tours as they were: a new tour did not count yet
  const old = tours.filter((x) => !(x.before && !x.before.length));
  const doneBefore = old.filter((x) => { const n = oldCount(x), b = badges[x.id] || {}; return n > 0 && [...Array(n).keys()].every((i) => b[i]); }).length;
  for (const tier of TIERS) {
    const need = tier.n === 'alle' ? old.length : Math.min(tier.n, old.length);
    if (need && doneBefore >= need) keepTier(tier, need);
  }
  for (const x of tours) {
    if (layout[x.id] !== x.stops.length && x.before && x.before.length && oldCount(x) === x.before.length) {
      const to = x.before.map((lm) => x.stops.findIndex((s) => s.lm === lm));
      if (badges[x.id]) {
        const moved = {};
        for (const [i, day] of Object.entries(badges[x.id])) if (to[i] >= 0) moved[to[i]] = day;
        badges[x.id] = moved;
      }
      for (const k of Object.keys(marks)) {
        const [id, i] = k.split('/');
        if (id !== x.id) continue;
        const m = marks[k];
        delete marks[k];
        if (to[i] >= 0) marks[`${id}/${to[i]}`] = m;
      }
    }
    layout[x.id] = x.stops.length;
  }
  save(K_BADGES, JSON.stringify(badges));
  save(K_MARKS, JSON.stringify(marks));
  save(K_LAYOUT, JSON.stringify(layout));
}
const tierName = (tier) => t('tier_' + tier.key);

function earn(tour, i) {
  const all = readBadges();
  all[tour.id] = { ...(all[tour.id] || {}), [i]: new Date().toISOString().slice(0, 10) };
  save(K_BADGES, JSON.stringify(all));
}

/** every badge of a tour at once (the solution word of a printed riddle map, see paper.js) */
export function earnAll(tour) {
  const all = readBadges();
  const day = new Date().toISOString().slice(0, 10);
  all[tour.id] = { ...(all[tour.id] || {}) };
  tour.stops.forEach((s, i) => { if (s.kids && !all[tour.id][i]) all[tour.id][i] = day; });
  save(K_BADGES, JSON.stringify(all));
}

function resetBadges(tour) {
  const all = readBadges();
  delete all[tour.id];
  save(K_BADGES, JSON.stringify(all));
  const marks = readMarks();
  for (const k of Object.keys(marks)) if (k.startsWith(tour.id + '/')) delete marks[k];
  save(K_MARKS, JSON.stringify(marks));
  for (const k of [...tried.keys()]) if (k.startsWith(tour.id + '/')) tried.delete(k);
}

/** text read aloud / shown for a stop in kids mode: the story, then the riddle */
export function kidsSpeech(stop) {
  const k = pick(stop.kids);
  return `${k.text} ${t('riddle')}: ${k.q}`;
}

/** the riddle card under the story; rerender() redraws the sheet */
export function riddleCard(app, tour, i, rerender) {
  const stop = tour.stops[i];
  const k = pick(stop.kids);
  const key = `${tour.id}/${i}`;
  const solved = hasBadge(tour, i);
  const wrong = tried.get(key) || new Set();
  const isNew = fresh === key;
  if (isNew) fresh = '';
  const badge = h('div', { class: 'kbadge' + (isNew ? ' pop' : '') },
    h('span', { class: 'ico', 'aria-hidden': 'true', text: stop.kids.icon }), h('b', { text: k.badge }));
  const answers = h('div', { class: 'answers' }, ...k.a.map((a, n) => {
    const right = n === stop.kids.ok;
    const cls = solved && right ? 'btn answer right' : wrong.has(n) ? 'btn answer wrong' : 'btn answer';
    return h('button', {
      class: cls, disabled: solved || wrong.has(n),
      on: { click: () => {
        if (right) {
          const before = TIERS.filter((x) => tierWon(app, x)).length;
          earn(tour, i); fresh = key;
          if (onSpot(app, stop)) mark(key, 'o');
          newTier = TIERS.filter((x) => tierWon(app, x)).length > before ? TIERS.filter((x) => tierWon(app, x)).pop() : null;
          track('Abzeichen', { tour: tour.id, station: String(i + 1) });
        } else { wrong.add(n); tried.set(key, wrong); mark(key, 'w'); }
        rerender();
        app.sheet.announce(right ? `${t('riddleRight')} ${k.badge}` : t('riddleWrong', { hint: k.hint }));
        // the answer's result (badge, share, certificate; or the hint) may lie under the buttons below the text
        const card = app.sheet.body.querySelector('.sec.riddle');
        const res = card && card.querySelector(right ? '.won' : '.hint');
        if (res) app.sheet.reveal(res, card);
      } },
    }, a);
  }));
  const lastWrong = !solved && wrong.size > 0;
  return h('div', { class: 'sec riddle' },
    h('h3', null, ico('❓'), ' ' + t('riddle')),
    h('p', { class: 'q', text: k.q }),
    answers,
    lastWrong ? h('p', { class: 'hint', text: t('riddleWrong', { hint: k.hint }) }) : null,
    solved ? h('div', { class: 'won' }, h('span', { text: t(isNew ? 'riddleRight' : 'badgeHave') }), badge,
      marked(tour, i, 'o') ? h('span', { class: 'stamp small', text: '📍 ' + t('onSiteStamp') }) : null) : null,
    solved ? badgeShareBtn(tour, i) : null,
    solved && allBadges(tour) ? h('button', { class: 'btn primary', style: 'margin-top:8px', on: { click: () => app.sheet.show(badgeBookView(app, tour)) } }, ico('📜'), ' ' + t('certReady')) : null,
    isNew && newTier ? h('button', { class: 'btn primary', style: 'margin-top:8px', on: { click: () => app.sheet.show(passView(app)) } }, ico(newTier.medal), ' ' + t('tierNew', { tier: tierName(newTier) })) : null);
}

let newTier = null; // a special certificate won with the answer just given

/** the riddle is solved standing at the stop (location on, within ON_SITE_M of the building) */
function onSpot(app, stop) {
  const loc = app.loc, lm = app.lmByName.get(stop.lm);
  return !!(loc && lm && loc.state !== 'off' && loc.hasFix && stopDistance(loc, lm) <= ON_SITE_M);
}

/** a badge name that may wrap after "/" and "-" (Burgfräulein/<wbr>Burgherr) in a narrow tile */
function breakable(s) {
  return String(s).split(/(?<=[/-])/).flatMap((part, i) => (i ? [h('wbr'), part] : [part]));
}

/** a slot of the badge book opens its stop; a printed round (paper.js) is no tour of its own, so in the old-town tour */
function openStop(app, tour, stop, i) {
  if (!tour.paper) { app.startTour(tour, i, { push: true }); return; }
  const alt = app.tours.find((x) => x.id === 'altstadt');
  if (alt) app.startTour(alt, alt.stops.indexOf(stop), { push: true });
}

/** "Mein Abzeichen-Heft": the badges of one tour, and the certificate once all are there */
function setStationNames(app) {
  // "Veste Coburg (Coburg Fortress)": the certificate has room for the English part only
  stationName = (stop) => {
    const lm = app.lmByName.get(stop.lm);
    const n = lm ? lmName(lm) : stop.lm;
    const m = n.match(/^.+ \((.+)\)$/);
    return m ? m[1] : n;
  };
}

export function badgeBookView(app, tour) {
  setStationNames(app);
  return {
    key: 'badges',
    title: () => t('badges'),
    render(body) {
      const kt = pick(tour.kids);
      body.append(h('div', { class: 'sec' },
        h('h3', { style: 'font-size:14px', text: kt.title }),
        h('p', { class: 'muted small', style: 'margin:0 0 8px', text: t('badgesIntro') }),
        h('div', { class: 'muted', text: t('badgeCount', { n: badgeCount(tour), m: badgeTotal(tour) }) }),
        smartTour(tour) ? h('div', { class: 'small', style: 'margin-top:4px', text: '⭐ ' + t('smartStar') }) : null,
        onSiteTour(tour) ? h('div', { class: 'small', style: 'margin-top:4px', text: '📍 ' + t('onSiteAll') }) : null));
      const grid = h('ol', { class: 'badgegrid' }, ...tour.stops.map((stop, i) => {
        if (!stop.kids) return null;
        const k = pick(stop.kids);
        const have = hasBadge(tour, i);
        const lm = app.lmByName.get(stop.lm);
        return h('li', { class: have ? 'have' : '' },
          h('button', { class: 'slot', title: lm ? lmName(lm) : stop.lm,
            'aria-label': t('badgeSlot', { i: i + 1, name: lm ? lmName(lm) : stop.lm, badge: have ? k.badge : t('badgeMissing') }),
            on: { click: () => openStop(app, tour, stop, i) } },
            h('span', { class: 'ico', 'aria-hidden': 'true', text: have ? stop.kids.icon : '?' }),
            h('span', { class: 'nm' }, breakable(have ? k.badge : t('badgeMissing'))),
            h('span', { class: 'no', text: String(i + 1) }),
            have && marked(tour, i, 'o') ? h('span', { class: 'site', title: t('onSiteStamp'), 'aria-label': t('onSiteStamp'), text: '📍' }) : null));
      }));
      body.append(h('div', { class: 'sec' }, grid));
      if (allBadges(tour)) {
        const name = h('input', { type: 'text', id: 'certName', maxlength: '40', value: load(K_NAME) || '', placeholder: t('certAnon'), autocomplete: 'given-name',
          on: { input: (e) => {
            save(K_NAME, e.target.value.trim() || null);
            clearTimeout(certTimer); certTimer = setTimeout(() => prepCert(tour, e.target.value), 300);
          } } });
        prepCert(tour, name.value);
        body.append(h('div', { class: 'sec' },
          h('h3', null, ico('📜'), ' ' + t('certTitle')),
          h('label', { for: 'certName', class: 'small muted', style: 'display:block;margin-bottom:4px', text: t('certName') }), name,
          h('div', { class: 'actions', style: 'margin-top:8px' },
            canShareFiles() ? h('button', { class: 'btn primary', on: { click: () => shareCert(tour, name.value) } }, t('certShare') + '…') : null,
            h('button', { class: 'btn' + (canShareFiles() ? '' : ' primary'), on: { click: () => downloadCert(tour, name.value) } }, ico('⬇'), ' ' + t('certDownload')),
            h('button', { class: 'btn', on: { click: () => printCert(tour, name.value) } }, ico('🖨'), ' ' + t('certPrint')))));
      }
      body.append(h('div', { class: 'sec' }, h('button', { class: 'btn', on: { click: () => app.sheet.show(passView(app)) } }, ico('🎒'), ' ' + t('passBtn', { n: passBadges(app), m: passTotal(app) }))));
      if (badgeCount(tour) > 0) {
        body.append(h('div', { class: 'sec' }, h('button', { class: 'link small muted', on: { click: () => {
          if (confirm(t('badgesResetAsk'))) { resetBadges(tour); app.sheet.render(); }
        } } }, t('badgesReset'))));
      }
    },
  };
}

// ---------------------------------------------------------------- certificate (drawn on a canvas, nothing leaves the device)
let stationName = (stop) => stop.lm; // set by the badge book, where the landmark names are known

/** up to two lines of text that fit into width w (breaks at spaces, after "-" and "/") */
function wrap(g, text, w) {
  const parts = text.split(/(?<=[\s/-])/);
  const lines = [''];
  for (const p of parts) {
    const cur = lines[lines.length - 1];
    if (cur && g.measureText((cur + p).trim()).width > w && lines.length < 2) lines.push(p);
    else lines[lines.length - 1] = cur + p;
  }
  return lines.map((l) => l.trim());
}

function certCanvas(tour, name) {
  const W = 1600, H = 1131; // A4 landscape
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const ink = '#2b2622', accent = '#b4513a', paper = '#fbf6ec', muted = '#6b6258';
  g.fillStyle = paper; g.fillRect(0, 0, W, H);
  g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(62, 62, W - 124, H - 124);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const serif = 'Georgia, "Times New Roman", serif';
  const emoji = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.fillStyle = accent; g.font = `bold 84px ${serif}`;
  g.fillText(t('certTitle'), W / 2, 172);
  g.fillStyle = ink; g.font = `30px ${serif}`;
  g.fillText(t('certBy'), W / 2, 236);
  g.font = `bold 68px ${serif}`;
  g.fillText(name || t('certAnon'), W / 2, 328, W - 240);
  g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.moveTo(380, 352); g.lineTo(W - 380, 352); g.stroke();
  g.font = `34px ${serif}`;
  g.fillText(t('certDid', { tour: pick(tour.kids).title }), W / 2, 410, W - 240);
  g.fillText(t('certAll', { n: badgeTotal(tour) }), W / 2, 456);
  // extra honours: every riddle right the first time, every badge won on the spot
  const extra = [smartTour(tour) ? '⭐ ' + t('smartStar') : '', onSiteTour(tour) ? '📍 ' + t('onSiteAll') : ''].filter(Boolean);
  if (extra.length) {
    g.fillStyle = accent; g.font = `italic 26px ${serif}`;
    g.fillText(extra.join('   ·   '), W / 2, 500, W - 240);
    g.fillStyle = ink;
  }
  // the badges: a medal with the picture, its name and the stop where it was won, in one or two rows
  const stops = tour.stops.filter((s) => s.kids);
  const rows = stops.length > 6 ? 2 : 1;
  const perRow = Math.ceil(stops.length / rows);
  const cellW = Math.min(230, (W - 220) / perRow), rowH = 190, top = rows === 1 ? 590 : extra.length ? 530 : 490;
  stops.forEach((stop, k) => {
    const r = Math.floor(k / perRow), inRow = r === rows - 1 ? stops.length - perRow * r : perRow;
    const x = W / 2 + ((k % perRow) - (inRow - 1) / 2) * cellW, y = top + r * rowH;
    g.beginPath(); g.arc(x, y + 46, 44, 0, Math.PI * 2);
    g.fillStyle = '#f3e2c4'; g.fill(); g.lineWidth = 4; g.strokeStyle = accent; g.stroke();
    g.font = `50px ${emoji}`; g.textBaseline = 'middle'; g.fillStyle = ink;
    g.fillText(stop.kids.icon, x, y + 49);
    g.textBaseline = 'alphabetic';
    g.font = `bold 22px ${serif}`;
    const lines = wrap(g, pick(stop.kids).badge, cellW - 16);
    lines.forEach((l, j) => g.fillText(l, x, y + 122 + j * 26, cellW - 12));
    g.fillStyle = muted; g.font = `italic 18px ${serif}`;
    g.fillText(stationName(stop), x, y + 122 + lines.length * 26 + 4, cellW - 12);
  });
  const date = new Date().toLocaleDateString(lang === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  g.fillStyle = ink; g.font = `30px ${serif}`; g.textAlign = 'left';
  g.fillText('Coburg, ' + date, 170, 1000);
  // Hannes signs by hand (in ink, above the line) and stamps his tower seal beside it
  drawSeal(g, 840, 968, 76, t('certSeal'));
  g.strokeStyle = ink; g.lineWidth = 2;
  g.beginPath(); g.moveTo(W - 540, 1004); g.lineTo(W - 170, 1004); g.stroke();
  drawSignature(g, W - 500, 974, 1.5);
  g.fillStyle = muted; g.textAlign = 'center'; g.font = `24px ${serif}`;
  g.fillText(t('certSignSub'), W - 355, 1038);
  return c;
}

// ---------------------------------------------------------------- sharing badges and the certificate (only when the child taps it)
const tourLink = (tour) => linkFor({ kind: 'tour', id: 'tour-' + tour.id });

function badgeCanvas(tour, stop) {
  const W = 1080;
  const c = document.createElement('canvas');
  c.width = W; c.height = W;
  const g = c.getContext('2d');
  const ink = '#2b2622', accent = '#b4513a', paper = '#fbf6ec';
  const serif = 'Georgia, "Times New Roman", serif';
  g.fillStyle = paper; g.fillRect(0, 0, W, W);
  g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(36, 36, W - 72, W - 72);
  g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(58, 58, W - 116, W - 116);
  g.textAlign = 'center';
  g.fillStyle = ink; g.font = `34px ${serif}`;
  g.fillText(t('badgeOf'), W / 2, 170, W - 200);
  g.font = `bold 44px ${serif}`;
  g.fillText('„' + pick(tour.kids).title + '“', W / 2, 230, W - 200);
  g.beginPath(); g.arc(W / 2, 520, 200, 0, Math.PI * 2);
  g.fillStyle = '#f3e2c4'; g.fill(); g.lineWidth = 12; g.strokeStyle = accent; g.stroke();
  g.font = '190px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textBaseline = 'middle'; g.fillStyle = ink;
  g.fillText(stop.kids.icon, W / 2, 530);
  g.textBaseline = 'alphabetic';
  g.fillStyle = accent; g.font = `bold 72px ${serif}`;
  g.fillText(pick(stop.kids).badge, W / 2, 830, W - 200);
  g.fillStyle = '#6b6258'; g.font = `30px ${serif}`;
  g.fillText(t('certSign') + ' · Coburg', W / 2, 920, W - 200);
  return c;
}

const badgePics = new Map();
function badgeShareBtn(tour, i) {
  const stop = tour.stops[i];
  const key = `${tour.id}/${i}/${lang}`;
  if (!badgePics.has(key)) badgePics.set(key, imageFile(badgeCanvas(tour, stop), (lang === 'en' ? 'badge' : 'abzeichen') + '.png'));
  const files = canShareFiles();
  return h('button', { class: 'btn', style: 'margin-top:8px', on: { click: () => {
    track('Teilen', { wie: 'Abzeichen', was: 'tour-' + tour.id });
    sendImage(badgePics.get(key), { title: 'Coburg · ' + pick(stop.kids).badge, text: t('badgeBrag', { b: pick(stop.kids).badge }), url: tourLink(tour) });
  } } }, files ? null : ico('⬇ '), t('badgeShare') + (files ? '…' : ''));
}

let certPic = null, certTimer = 0;
function prepCert(tour, name) {
  certPic = imageFile(certCanvas(tour, name.trim()), (lang === 'en' ? 'watchman-certificate' : 'tuermer-urkunde') + '.png');
  certPic.for = name.trim();
}
function shareCert(tour, name) {
  track('Urkunde', { art: 'teilen', tour: tour.id }); // never the name
  clearTimeout(certTimer);
  if (!certPic || certPic.for !== name.trim()) prepCert(tour, name);
  sendImage(certPic, { title: t('certTitle'), text: t('certBrag', { tour: pick(tour.kids).title }), url: tourLink(tour) });
}

function downloadCert(tour, name, counted) {
  if (!counted) track('Urkunde', { art: 'laden', tour: tour.id });
  const a = document.createElement('a');
  a.href = certCanvas(tour, name.trim()).toDataURL('image/png');
  a.download = (lang === 'en' ? 'watchman-certificate' : 'tuermer-urkunde') + '.png';
  document.body.append(a); a.click(); a.remove();
}

function printCert(tour, name) {
  track('Urkunde', { art: 'drucken', tour: tour.id });
  printImage(certCanvas(tour, name.trim()).toDataURL('image/png'), () => downloadCert(tour, name, true));
}

/** a certificate picture in a new window, printed on A4 landscape; fallback() when popups are blocked */
function printImage(url, fallback) {
  const w = window.open('', '_blank');
  if (!w) return fallback();
  w.document.write(`<!doctype html><title>${t('certTitle')}</title><style>@page{size:A4 landscape;margin:8mm}body{margin:0}img{display:block;width:100%;max-height:100vh;object-fit:contain}</style><img src="${url}">`);
  w.document.close();
  // print once the picture is there; set from here, not as onload="…" in the page, which the Content-Security-Policy blocks
  const img = w.document.querySelector('img');
  const go = () => setTimeout(() => w.print(), 50);
  if (img.complete) go(); else img.addEventListener('load', go, { once: true });
}

// ---------------------------------------------------------------- "Mein Sammelpass": all kids tours, and the special certificates
export function passBadges(app) { return kidsTours(app).reduce((n, x) => n + badgeCount(x), 0); }
export function passTotal(app) { return kidsTours(app).reduce((n, x) => n + badgeTotal(x), 0); }

let hannesAudio = null;
/** Hannes congratulates on a special certificate (recorded with tts.py; kids.json from content.py) */
function playCongrats(app, tier, btn) {
  const rec = app.kidsExtra && app.kidsExtra.certs && app.kidsExtra.certs[tier.key] && app.kidsExtra.certs[tier.key].audio;
  const r = rec && (rec[lang] || rec.de);
  if (!r) return;
  if (app.tourPlayer) app.tourPlayer.stopSpeech();
  if (hannesAudio && !hannesAudio.paused) { hannesAudio.pause(); hannesAudio = null; btn.setAttribute('aria-pressed', 'false'); return; }
  hannesAudio = new Audio(import.meta.env.BASE_URL + r.f);
  btn.setAttribute('aria-pressed', 'true');
  hannesAudio.onended = () => btn.setAttribute('aria-pressed', 'false');
  hannesAudio.play().catch(() => btn.setAttribute('aria-pressed', 'false'));
  track('Urkunde', { art: 'anhoeren', tour: 'stufe-' + tier.key });
}

export function passView(app) {
  setStationNames(app);
  return {
    key: 'pass',
    title: () => t('passTitle'),
    render(body) {
      const tours = kidsTours(app);
      const done = toursDone(app);
      body.append(h('div', { class: 'sec' },
        h('p', { class: 'muted small', style: 'margin:0 0 8px', text: t('passIntro') }),
        h('div', { class: 'passsum' },
          h('b', { text: t('badgeCount', { n: passBadges(app), m: passTotal(app) }) }),
          h('span', { class: 'muted', text: ' · ' + t('passTours', { k: done, n: tours.length }) }))));
      // one row per tour: progress, star, on the spot, and a way in
      const list = h('ul', { class: 'passlist' }, ...tours.map((tour) => {
        const n = badgeCount(tour), m = badgeTotal(tour);
        const icon = (tour.stops.filter((s) => s.kids).pop() || {}).kids.icon;
        return h('li', { class: allBadges(tour) ? 'done' : '' },
          h('button', { class: 'passrow', 'aria-label': `${pick(tour.kids).title}: ${t('badgeCount', { n, m })}${smartTour(tour) ? ', ' + t('smartStar') : ''}`,
          },
            h('span', { class: 'ico', 'aria-hidden': 'true', text: allBadges(tour) ? icon : '🧩' }),
            h('span', { class: 'nm' }, h('b', { text: pick(tour.kids).title }),
              h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round((100 * n) / Math.max(1, m))}%` }))),
            h('span', { class: 'cnt', 'aria-hidden': 'true', text: `${n}/${m}${smartTour(tour) ? ' ⭐' : ''}${onSiteTour(tour) ? ' 📍' : ''}` })));
      }));
      // a click on a tour without any badge starts it; with badges it opens its badge book
      list.querySelectorAll('.passrow').forEach((b, k) => {
        b.onclick = () => { const tour = tours[k]; if (badgeCount(tour)) app.sheet.show(badgeBookView(app, tour)); else app.startTour(tour, 0, { push: true }); };
      });
      body.append(h('div', { class: 'sec' }, list));
      // the special certificates
      const sec = h('div', { class: 'sec' }, h('h3', null, ico('🏅'), ' ' + t('tiersTitle')),
        h('p', { class: 'muted small', style: 'margin:0 0 8px', text: t('tiersIntro', { a: TIERS[0].n, b: TIERS[1].n }) }));
      let name = null;
      for (const tier of TIERS) {
        const won = tierWon(app, tier), need = won ? tierWonWith(app, tier) : tierNeed(app, tier);
        const card = h('div', { class: 'tier' + (won ? ' won' : '') },
          h('span', { class: 'ico', 'aria-hidden': 'true', text: won ? tier.medal : '🔒' }),
          h('div', { class: 'tx' }, h('b', { text: tierName(tier) }),
            h('div', { class: 'muted small', text: won ? t('tierHave', { n: need }) : t(need - done === 1 ? 'tierLeft1' : 'tierLeft', { n: need - done, m: need }) })));
        if (won) {
          const rec = app.kidsExtra && app.kidsExtra.certs && app.kidsExtra.certs[tier.key] && app.kidsExtra.certs[tier.key].audio;
          const acts = h('div', { class: 'actions', style: 'margin-top:6px' });
          if (rec) {
            const b = h('button', { class: 'btn', 'aria-pressed': 'false' }, ico('▶'), ' ' + t('hannesCongrats'));
            b.addEventListener('click', () => playCongrats(app, tier, b));
            acts.append(b);
          }
          const nm = () => (name ? name.value : load(K_NAME) || '');
          if (canShareFiles()) acts.append(h('button', { class: 'btn primary', on: { click: () => shareTierCert(app, tier, nm()) } }, t('certShare') + '…'));
          acts.append(h('button', { class: 'btn', on: { click: () => downloadTierCert(app, tier, nm()) } }, ico('⬇'), ' ' + t('certDownload')));
          acts.append(h('button', { class: 'btn', on: { click: () => printTierCert(app, tier, nm()) } }, ico('🖨'), ' ' + t('certPrint')));
          card.querySelector('.tx').append(acts);
        }
        sec.append(card);
      }
      if (TIERS.some((x) => tierWon(app, x))) {
        name = h('input', { type: 'text', id: 'passName', maxlength: '40', value: load(K_NAME) || '', placeholder: t('certAnon'), autocomplete: 'given-name',
          on: { input: (e) => save(K_NAME, e.target.value.trim() || null) } });
        sec.insertBefore(h('div', { style: 'margin-bottom:10px' },
          h('label', { for: 'passName', class: 'small muted', style: 'display:block;margin-bottom:4px', text: t('certName') }), name), sec.children[2]);
      }
      body.append(sec);
    },
  };
}

/** the certificate for a tier: all finished tours as medals, in the tier's colour */
function tierCanvas(app, tier, name) {
  const W = 1600, H = 1131;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const ink = '#2b2622', accent = '#b4513a', paper = '#fbf6ec', muted = '#6b6258', ring = tier.ring;
  const serif = 'Georgia, "Times New Roman", serif';
  const emoji = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.fillStyle = paper; g.fillRect(0, 0, W, H);
  g.strokeStyle = ring; g.lineWidth = 14; g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(66, 66, W - 132, H - 132);
  g.textAlign = 'center';
  g.font = `110px ${emoji}`; g.textBaseline = 'middle';
  g.fillText(tier.medal, W / 2, 150);
  g.textBaseline = 'alphabetic';
  g.fillStyle = accent; g.font = `bold 76px ${serif}`;
  g.fillText(t('tierCertTitle', { tier: tierName(tier) }), W / 2, 290, W - 240);
  g.fillStyle = ink; g.font = `30px ${serif}`;
  g.fillText(t('certBy'), W / 2, 348);
  g.font = `bold 64px ${serif}`;
  g.fillText(name || t('certAnon'), W / 2, 432, W - 240);
  g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.moveTo(380, 456); g.lineTo(W - 380, 456); g.stroke();
  const done = kidsTours(app).filter(allBadges);
  g.font = `32px ${serif}`;
  g.fillText(t('tierCertDid', { k: done.length, n: done.reduce((s, x) => s + badgeTotal(x), 0) }), W / 2, 510, W - 240);
  // the finished tours: the medal of each tour's last badge, the tour's name, a star for the clever ones
  const perRow = Math.max(1, Math.min(done.length, 4)), rows = Math.ceil(done.length / perRow);
  const cellW = Math.min(320, (W - 240) / perRow), rowH = rows > 1 ? 165 : 200, top = rows > 1 ? 560 : 600;
  done.forEach((tour, k) => {
    const r = Math.floor(k / perRow), inRow = r === rows - 1 ? done.length - perRow * r : perRow;
    const x = W / 2 + ((k % perRow) - (inRow - 1) / 2) * cellW, y = top + r * rowH;
    const rad = rows > 1 ? 40 : 48;
    g.beginPath(); g.arc(x, y + rad, rad, 0, Math.PI * 2);
    g.fillStyle = '#f3e2c4'; g.fill(); g.lineWidth = 5; g.strokeStyle = ring; g.stroke();
    g.font = `${Math.round(rad * 1.1)}px ${emoji}`; g.textBaseline = 'middle'; g.fillStyle = ink;
    g.fillText((tour.stops.filter((s) => s.kids).pop() || {}).kids.icon, x, y + rad + 3);
    g.textBaseline = 'alphabetic';
    g.font = `bold 21px ${serif}`;
    const lines = wrap(g, pick(tour.kids).title, cellW - 20);
    lines.forEach((l, j) => g.fillText(l, x, y + rad * 2 + 30 + j * 25, cellW - 16));
    if (smartTour(tour) || onSiteTour(tour)) {
      g.font = `20px ${emoji}`;
      g.fillText((smartTour(tour) ? '⭐' : '') + (onSiteTour(tour) ? '📍' : ''), x, y + rad * 2 + 30 + lines.length * 25 + 2);
    }
  });
  const date = new Date().toLocaleDateString(lang === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  g.fillStyle = ink; g.font = `30px ${serif}`; g.textAlign = 'left';
  g.fillText('Coburg, ' + date, 170, 1000);
  drawSeal(g, 840, 968, 76, t('certSeal'));
  g.strokeStyle = ink; g.lineWidth = 2;
  g.beginPath(); g.moveTo(W - 540, 1004); g.lineTo(W - 170, 1004); g.stroke();
  drawSignature(g, W - 500, 974, 1.5);
  g.fillStyle = muted; g.textAlign = 'center'; g.font = `24px ${serif}`;
  g.fillText(t('certSignSub'), W - 355, 1038);
  return c;
}

const tierFile = (tier) => (lang === 'en' ? 'watchman-certificate-' : 'tuermer-urkunde-') + tier.key + '.png';
function shareTierCert(app, tier, name) {
  track('Urkunde', { art: 'teilen', tour: 'stufe-' + tier.key }); // never the name
  sendImage(imageFile(tierCanvas(app, tier, name.trim()), tierFile(tier)), { title: t('tierCertTitle', { tier: tierName(tier) }), text: t('tierBrag', { tier: tierName(tier) }), url: linkFor({ kind: 'tour', id: 'tour-' + kidsTours(app)[0].id }) });
}
function downloadTierCert(app, tier, name, counted) {
  if (!counted) track('Urkunde', { art: 'laden', tour: 'stufe-' + tier.key });
  const a = document.createElement('a');
  a.href = tierCanvas(app, tier, name.trim()).toDataURL('image/png');
  a.download = tierFile(tier);
  document.body.append(a); a.click(); a.remove();
}
function printTierCert(app, tier, name) {
  track('Urkunde', { art: 'drucken', tour: 'stufe-' + tier.key });
  printImage(tierCanvas(app, tier, name.trim()).toDataURL('image/png'), () => downloadTierCert(app, tier, name, true));
}
