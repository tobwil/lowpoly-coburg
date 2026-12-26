// Kindermodus: the tours told by Hannes, the (made-up) watchman of the Spitaltor, with a riddle and a badge per stop.
// Texts come from pipeline/tours_kids.json (tour.kids, stop.kids). Badges are kept in localStorage only.
import { t, pick, lang } from './i18n.js';
import { drawSignature, drawSeal } from './signature.js';
import { track } from './analytics.js';
import { h, ico } from './sheet.js';
import { lmName } from './places.js';
import { imageFile, sendImage, canShareFiles, linkFor } from './share.js';
import { stopDistance } from './tours.js';
import { school, schoolKey, stopOrder, lastStop } from './school.js';
import THEME_DATA from './kids-themes.json';

const K_ON = 'coburg-kids', K_BADGES = 'coburg-badges', K_NAME = 'coburg-kidname', K_MARKS = 'coburg-badge-marks';
// number of stops per tour when its badges were last stored, and the special certificates won so far
const K_LAYOUT = 'coburg-badge-layout', K_TIERS = 'coburg-tiers';
// a badge counts as won "on the spot" when the riddle is solved this close to the stop (with location on)
const ON_SITE_M = 60;
// the chosen riddle level (1 Knappe, 2 Wächter, 3 Türmer-Profi) and the closing riddles solved ({tour: day})
const K_LEVEL = 'coburg-kids-level', K_FINALE = 'coburg-finale';
// theme badges across tours won so far ({key: day}, see kids-themes.json)
const K_THEMES = 'coburg-themes';

// a class run (school.js) keeps its badges, marks, certificates and name apart from the child's own
const OWN = new Set([K_BADGES, K_MARKS, K_LAYOUT, K_TIERS, K_FINALE, K_NAME, K_THEMES]);
const sk = (key) => (OWN.has(key) ? schoolKey(key) : key);
function load(key) { try { return localStorage.getItem(sk(key)); } catch { return null; } }
function save(key, v) { try { if (v === null) localStorage.removeItem(sk(key)); else localStorage.setItem(sk(key), v); } catch { /* storage unavailable */ } }

let on = load(K_ON) === '1';

// ---------------------------------------------------------------- riddle levels
// 1 "Knappe": kindergarten to year 2, picture answers, Hannes reads question, answers and hint aloud;
// 2 "Wächter": years 3 and 4, the riddle every stop has; 3 "Türmer-Profi": from year 4, four answers after an
// expert fact. Tours without "levels" (tours_kids.json) are played at level 2 whatever is chosen.
export const LEVELS = [{ n: 1, key: 'knappe', icon: '🐣' }, { n: 2, key: 'waechter', icon: '🛡️' }, { n: 3, key: 'profi', icon: '🔭' }];
const isLevel = (v) => v === 1 || v === 2 || v === 3;
let level = isLevel(+load(K_LEVEL)) ? +load(K_LEVEL) : 2;
// a link for a class or group: ?stufe=1 (or ?level=1) sets the level and turns the kids mode on
try {
  const q = new URLSearchParams(location.search), v = +(q.get('stufe') || q.get('level'));
  if (isLevel(v)) { level = v; save(K_LEVEL, String(v)); on = true; save(K_ON, '1'); }
} catch { /* no location */ }
/** the riddle level; in a class run the one the teacher chose */
export function kidsLevel() { return school() ? school().level : level; }
export function setKidsLevel(v) { if (isLevel(v) && !school()) { level = v; save(K_LEVEL, v === 2 ? null : String(v)); } }
export const levelName = (n) => t('lv_' + LEVELS[n - 1].key);
/** the tour has riddles in more than one level */
export function hasLevels(tour) { return !!tour && tour.stops.some((s) => s.kids && s.kids.levels); }
/** the level a tour is played at: the chosen one when the tour has riddles for it, else level 2 */
export function tourLevel(tour) { const lv = kidsLevel(); return lv !== 2 && hasLevels(tour) ? lv : 2; }
/** the riddle of a stop at the tour's level: question, answers, hint, index of the right one; pics (level 1), pro (level 3) */
export function riddleOf(tour, stop) {
  const lv = tourLevel(tour), L = lv !== 2 && stop.kids.levels && stop.kids.levels[lv];
  if (!L) { const k = pick(stop.kids); return { lv: 2, ok: stop.kids.ok, q: k.q, a: k.a, hint: k.hint }; }
  const k = pick(L);
  return { lv, ok: L.ok, q: k.q, a: k.a, hint: k.hint, pro: k.pro, pics: L.pics, hintAudio: L.hintAudio && (L.hintAudio[lang] || null) };
}
/**
 * Hannes' recording of a stop in the kids mode: at level 2 story and riddle in one file; at the other levels
 * the story alone, then (next) the question of the level. null: no recording (the device voice reads instead)
 */
export function kidsRecording(tour, stop) {
  const k = stop.kids, r = riddleOf(tour, stop);
  if (r.lv !== 2) {
    const story = k.story && k.story[lang], q = k.levels[r.lv].audio && k.levels[r.lv].audio[lang];
    return story && q ? { f: story.f, d: story.d + q.d, next: q } : null;
  }
  return (k.audio && k.audio[lang]) || null;
}
// read again each time, so another tab (or a reset) is picked up
function readBadges() { try { return JSON.parse(load(K_BADGES) || '{}') || {}; } catch { return {}; } }
// marks per stop ("tour/i"): "w" a wrong answer was given (no star for that tour), "o" solved on the spot,
// "p" won with the solution word of a Laufzettel (no star either)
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

export function kidsOn() { return on || !!school(); }
export function setKidsOn(v) { if (school()) return; on = !!v; save(K_ON, on ? '1' : null); }
/** the tour is shown in its kids version (tours that exist only for kids always are) */
export function kidsActive(tour) { return !!(tour && tour.kids) && (kidsOn() || tour.only === 'kids'); }
/** all tours with a kids version, in the order of the list */
export function kidsTours(app) { return app.tours.filter((x) => x.kids); }

function got(tour) { return readBadges()[tour.id] || {}; }
export function hasBadge(tour, i) { return !!got(tour)[i]; }
export function badgeCount(tour) { return tour.stops.filter((s, i) => s.kids && hasBadge(tour, i)).length; }
export function badgeTotal(tour) { return tour.stops.filter((s) => s.kids).length; }
export function allBadges(tour) { return badgeTotal(tour) > 0 && badgeCount(tour) === badgeTotal(tour); }
// ---------------------------------------------------------------- theme badges across tours (kids-themes.json)
export const THEMES = THEME_DATA.themes;
function readThemes() { try { return JSON.parse(load(K_THEMES) || '{}') || {}; } catch { return {}; } }
/** the riddle at this landmark is solved, in any kids tour */
function lmSolved(app, name) { return kidsTours(app).some((x) => x.stops.some((s, i) => s.lm === name && s.kids && hasBadge(x, i))); }
/** the theme's landmarks that are part of a kids tour (a renamed or dropped one does not block the badge) */
const themeLms = (app, th) => th.lms.filter((n) => kidsTours(app).some((x) => x.stops.some((s) => s.lm === n && s.kids)));
export function themeProgress(app, th) {
  const lms = themeLms(app, th), got = lms.filter((n) => lmSolved(app, n));
  return { lms, got, n: lms.length };
}
/** a theme badge, once won, stays won */
export function themeWon(app, th) {
  const all = readThemes();
  if (all[th.key]) return true;
  const p = themeProgress(app, th);
  if (!p.n || p.got.length < p.n) return false;
  all[th.key] = new Date().toISOString().slice(0, 10);
  save(K_THEMES, JSON.stringify(all));
  return true;
}
const themesWon = (app) => THEMES.filter((th) => themeWon(app, th));

/**
 * A class run's result for its tour (school.js): badges, riddles solved at the first try (no wrong answer, no hint
 * opened), solved on the spot, and the closing riddle where the tour has one at its level. done: all of it.
 */
export function classResult(tour) {
  const won = tour.stops.map((s, i) => !!s.kids && hasBadge(tour, i));
  const n = badgeTotal(tour), got = won.filter(Boolean).length;
  const first = won.filter((w, i) => w && !marked(tour, i, 'w')).length;
  const site = won.filter((w, i) => w && marked(tour, i, 'o')).length;
  const f = tour.kids && tour.kids.finale, fin = !!f && tourLevel(tour) === f.level, finWon = fin && finaleWon(tour);
  return { n, got, first, site, fin, finWon, done: n > 0 && got === n && (!fin || finWon) };
}
/** where a group carries on: the first stop in its order without a badge (the first one when all are there) */
export function resumeStop(tour) {
  const o = stopOrder(tour), k = o.find((i) => tour.stops[i].kids && !hasBadge(tour, i));
  return k === undefined ? o[0] : k;
}
/** "Schlaukopf": every riddle of the tour solved, none of them after a wrong answer (not known for a printed round) */
export function smartTour(tour) { return !tour.paper && allBadges(tour) && tour.stops.every((s, i) => !s.kids || (!marked(tour, i, 'w') && !marked(tour, i, 'p'))); }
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
export function earnAll(tour, sheet = false) {
  const all = readBadges();
  const day = new Date().toISOString().slice(0, 10);
  all[tour.id] = { ...(all[tour.id] || {}) };
  tour.stops.forEach((s, i) => {
    if (!s.kids || all[tour.id][i]) return;
    all[tour.id][i] = day;
    if (sheet) mark(`${tour.id}/${i}`, 'p'); // solved on a class sheet: no star, nobody saw the first try
  });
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
  const fin = readFinale();
  if (fin[tour.id]) { delete fin[tour.id]; save(K_FINALE, JSON.stringify(fin)); }
  finalePicks.delete(tour.id);
}

/** text read aloud by the device voice for a stop in kids mode: the story, then the riddle of the level */
export function kidsSpeech(tour, stop) {
  const k = pick(stop.kids), r = riddleOf(tour, stop);
  if (r.lv === 3) return `${k.text} ${t('proFact')} ${r.pro} ${t('riddle')}: ${r.q}`;
  if (r.lv === 1) return `${k.text} ${t('riddle')}: ${r.q} ${r.a.join('? ')}?`;
  return `${k.text} ${t('riddle')}: ${r.q}`;
}

let hintAudio = null;
/** level 1: Hannes reads the hint aloud after a wrong answer (the tap allows the browser to play it) */
function sayHint(app, r) {
  if (!r.hintAudio) return;
  if (app.tourPlayer) app.tourPlayer.stopSpeech();
  if (hintAudio) hintAudio.pause();
  hintAudio = new Audio(import.meta.env.BASE_URL + r.hintAudio.f);
  hintAudio.play().catch(() => { /* not allowed: the hint is on screen */ });
}
const hinted = new Set(); // "tour/i" whose hint was opened at level 3 (this visit only)

/** the riddle card under the story (and at the last stop the closing riddle); rerender() redraws the sheet */
export function riddleCard(app, tour, i, rerender) {
  const stop = tour.stops[i];
  const k = pick(stop.kids);
  const r = riddleOf(tour, stop);
  const key = `${tour.id}/${i}`;
  const solved = hasBadge(tour, i);
  const wrong = tried.get(key) || new Set();
  const isNew = fresh === key;
  if (isNew) fresh = '';
  const badge = badgeChip(tour, i, isNew);
  const pics = r.pics && r.pics.length === r.a.length;
  const answers = h('div', { class: 'answers' + (pics ? ' pics' : '') }, ...r.a.map((a, n) => {
    const right = n === r.ok;
    const cls = solved && right ? 'btn answer right' : wrong.has(n) ? 'btn answer wrong' : 'btn answer';
    return h('button', {
      class: cls, disabled: solved || wrong.has(n),
      on: { click: () => {
        if (right) {
          const before = TIERS.filter((x) => tierWon(app, x)).length, themesBefore = themesWon(app).map((x) => x.key);
          earn(tour, i); fresh = key;
          if (r.lv !== 2) mark(key, String(r.lv));
          if (onSpot(app, stop)) mark(key, 'o');
          newTier = TIERS.filter((x) => tierWon(app, x)).length > before ? TIERS.filter((x) => tierWon(app, x)).pop() : null;
          newTheme = themesWon(app).find((x) => !themesBefore.includes(x.key)) || null;
          track('Abzeichen', { tour: tour.id, station: String(i + 1), stufe: String(r.lv) });
        } else { wrong.add(n); tried.set(key, wrong); mark(key, 'w'); if (r.lv === 1) sayHint(app, r); }
        rerender();
        app.sheet.announce(right ? `${t('riddleRight')} ${k.badge}` : t('riddleWrong', { hint: r.hint }));
        // the answer's result (badge, share, certificate; or the hint) may lie under the buttons below the text
        const card = app.sheet.body.querySelector('.sec.riddle');
        const res = card && card.querySelector(right ? '.won' : '.hint');
        if (res) app.sheet.reveal(res, card);
      } },
    }, ...(pics ? [h('span', { class: 'pic', 'aria-hidden': 'true', text: r.pics[n] }), h('span', { class: 'lbl', text: a })] : [a]));
  }));
  const lastWrong = !solved && wrong.size > 0;
  // level 3: the hint is there to open, but whoever opens it (or answers wrong) gets no star for the tour
  const proHint = r.lv === 3 && !solved && !lastWrong;
  const showHint = lastWrong || (proHint && hinted.has(key));
  const last = i === lastStop(tour); // in a class run the group may have started at another stop
  return [h('div', { class: 'sec riddle' + (r.lv !== 2 ? ' lv' + r.lv : '') },
    h('h3', null, ico('❓'), ' ' + t('riddle'), r.lv !== 2 ? h('span', { class: 'lvtag', text: LEVELS[r.lv - 1].icon + ' ' + levelName(r.lv) }) : null),
    r.pro ? h('p', { class: 'pro' }, h('b', { text: t('proFact') }), ' ' + r.pro) : null,
    h('p', { class: 'q', text: r.q }),
    answers,
    showHint ? h('p', { class: 'hint', text: lastWrong ? t('riddleWrong', { hint: r.hint }) : t('hintIs', { hint: r.hint }) }) : null,
    proHint && !hinted.has(key) ? h('button', { class: 'link small', style: 'margin-top:8px', on: { click: () => {
      hinted.add(key); mark(key, 'w'); rerender();
      const card = app.sheet.body.querySelector('.sec.riddle'), res = card && card.querySelector('.hint');
      if (res) app.sheet.reveal(res, card);
    } } }, ico('💡'), ' ' + t('proHintBtn')) : null,
    solved ? h('div', { class: 'won' }, h('span', { text: t(isNew ? 'riddleRight' : 'badgeHave') }), badge,
      marked(tour, i, 'o') ? h('span', { class: 'stamp small', text: '📍 ' + t('onSiteStamp') }) : null) : null,
    solved ? badgeShareBtn(tour, i) : null,
    solved && allBadges(tour) ? h('button', { class: 'btn primary', style: 'margin-top:8px', on: { click: () => app.sheet.show(badgeBookView(app, tour)) } }, ico('📜'), ' ' + t('certReady')) : null,
    isNew && newTier ? h('button', { class: 'btn primary', style: 'margin-top:8px', on: { click: () => app.sheet.show(passView(app)) } }, ico(newTier.medal), ' ' + t('tierNew', { tier: tierName(newTier) })) : null,
    isNew && newTheme ? h('button', { class: 'btn primary', style: 'margin-top:8px', on: { click: () => app.sheet.show(passView(app)) } }, ico(newTheme.icon), ' ' + t('themeNew', { badge: pick(newTheme).badge })) : null),
    last && solved && finaleOpen(tour) ? finaleCard(app, tour, rerender) : null].filter(Boolean);
}

/** a badge as a chip, framed in the colour of the level it was won at */
function badgeChip(tour, i, pop) {
  const stop = tour.stops[i], lv = badgeLevel(tour, i);
  return h('div', { class: 'kbadge' + (pop ? ' pop' : '') + (lv !== 2 ? ' lv' + lv : '') },
    h('span', { class: 'ico', 'aria-hidden': 'true', text: stop.kids.icon }), h('b', { text: pick(stop.kids).badge }),
    lv !== 2 ? h('span', { class: 'lvmark', title: levelName(lv), 'aria-label': levelName(lv), text: LEVELS[lv - 1].icon }) : null);
}
/** the level a badge was won at (2 for badges from before the levels) */
function badgeLevel(tour, i) { return marked(tour, i, '1') ? 1 : marked(tour, i, '3') ? 3 : 2; }
/** the level of a finished tour for its certificate: the lowest level any of its badges was won at */
function certLevel(tour) { return Math.min(...tour.stops.map((s, i) => (s.kids ? badgeLevel(tour, i) : 3))); }

// ---------------------------------------------------------------- closing riddle of a tour (level 3): events in order
function readFinale() { try { return JSON.parse(load(K_FINALE) || '{}') || {}; } catch { return {}; } }
export function finaleWon(tour) { return !!readFinale()[tour.id]; }
/** the closing riddle is on offer: the tour has one, it is played at its level and every riddle of the tour is solved */
function finaleOpen(tour) { const f = tour.kids && tour.kids.finale; return !!f && tourLevel(tour) === f.level && allBadges(tour); }
const finalePicks = new Map(); // tour id → indices tapped so far (this visit)
const finaleOrder = new Map(); // tour id → shuffled order of the items, the same during a visit
let finaleWrong = '';
let finaleAudio = null;

function finaleCard(app, tour, rerender) {
  const f = tour.kids.finale, k = pick(f), won = finaleWon(tour);
  if (!finaleOrder.has(tour.id)) {
    const o = k.items.map((_, n) => n);
    // shuffled, but never already in the right order
    do { for (let n = o.length - 1; n > 0; n--) { const m = Math.floor(Math.random() * (n + 1)); [o[n], o[m]] = [o[m], o[n]]; } } while (o.every((x, n) => x === n));
    finaleOrder.set(tour.id, o);
  }
  const picks = won ? k.items.map((_, n) => n) : finalePicks.get(tour.id) || [];
  const rec = f.audio && f.audio[lang];
  const list = h('ol', { class: 'finale-items' }, ...finaleOrder.get(tour.id).map((n) => {
    const at = picks.indexOf(n);
    return h('li', null, h('button', { class: 'btn answer' + (at >= 0 ? ' right' : ''), disabled: won || at >= 0,
      'aria-label': at >= 0 ? `${at + 1}. ${k.items[n]}` : k.items[n],
      on: { click: () => {
        const want = picks.length;
        if (n !== want) {
          finalePicks.delete(tour.id); finaleWrong = tour.id;
          app.sheet.announce(t('finaleWrong', { hint: k.hint }));
        } else {
          finalePicks.set(tour.id, [...picks, n]); finaleWrong = '';
          if (want + 1 === k.items.length) {
            const all = readFinale(); all[tour.id] = new Date().toISOString().slice(0, 10); save(K_FINALE, JSON.stringify(all));
            fresh = tour.id + '/f';
            track('Abzeichen', { tour: tour.id, station: 'Abschluss', stufe: String(f.level) });
            app.sheet.announce(`${t('finaleRight')} ${k.badge}`);
          }
        }
        rerender();
        const card = app.sheet.body.querySelector('.sec.finale'), res = card && card.querySelector('.won, .hint');
        if (res) app.sheet.reveal(res, card);
      } } },
    at >= 0 ? h('span', { class: 'pos', 'aria-hidden': 'true', text: String(at + 1) }) : null,
    h('span', { class: 'lbl', text: k.items[n] + (won ? ` (${f.years[n]})` : '') })));
  }));
  const isNew = fresh === tour.id + '/f';
  if (isNew) fresh = '';
  return h('div', { class: 'sec riddle finale lv' + f.level },
    h('h3', null, ico(f.icon), ' ' + t('finaleTitle')),
    h('p', { class: 'q', text: k.say }),
    rec ? h('button', { class: 'btn', style: 'margin-bottom:8px', on: { click: () => {
      if (app.tourPlayer) app.tourPlayer.stopSpeech();
      if (finaleAudio && !finaleAudio.paused) { finaleAudio.pause(); return; }
      finaleAudio = new Audio(import.meta.env.BASE_URL + rec.f); finaleAudio.play().catch(() => {});
    } } }, ico('▶'), ' ' + t('finalePlay')) : null,
    won ? null : h('p', { class: 'muted small', style: 'margin:0 0 6px', text: t('finaleHow') }),
    list,
    finaleWrong === tour.id && !won ? h('p', { class: 'hint', text: t('finaleWrong', { hint: k.hint }) }) : null,
    won ? h('div', { class: 'won' }, h('span', { text: t(isNew ? 'finaleRight' : 'badgeHave') }),
      h('div', { class: 'kbadge lv' + f.level + (isNew ? ' pop' : '') }, h('span', { class: 'ico', 'aria-hidden': 'true', text: f.icon }), h('b', { text: k.badge }))) : null);
}

let newTier = null; // a special certificate won with the answer just given
let newTheme = null; // a theme badge won with it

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
            have && marked(tour, i, 'o') ? h('span', { class: 'site', title: t('onSiteStamp'), 'aria-label': t('onSiteStamp'), text: '📍' }) : null,
            have && badgeLevel(tour, i) !== 2 ? h('span', { class: 'lvmark', title: levelName(badgeLevel(tour, i)), 'aria-label': levelName(badgeLevel(tour, i)), text: LEVELS[badgeLevel(tour, i) - 1].icon }) : null));
      }));
      // the closing riddle's badge, once it is on offer at the chosen level or won
      const fin = tour.kids.finale;
      if (fin && (finaleWon(tour) || tourLevel(tour) === fin.level)) {
        const fk = pick(fin), have = finaleWon(tour);
        grid.append(h('li', { class: (have ? 'have ' : '') + 'fin lv' + fin.level },
          h('button', { class: 'slot', 'aria-label': t('badgeSlot', { i: t('finaleTitle'), name: pick(tour.kids).title, badge: have ? fk.badge : t('badgeMissing') }),
            on: { click: () => openStop(app, tour, tour.stops[tour.stops.length - 1], tour.stops.length - 1) } },
            h('span', { class: 'ico', 'aria-hidden': 'true', text: have ? fin.icon : '?' }),
            h('span', { class: 'nm' }, breakable(have ? fk.badge : t('badgeMissing'))),
            h('span', { class: 'no', text: '★' }))));
      }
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
      if (school()) return; // a class run: one tour only, and no reset that would wipe the wrong answers from the result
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
  g.fillText(t('certAll', { n: badgeTotal(tour) }) + (hasLevels(tour) ? ' ' + t('certLevel', { lv: levelName(certLevel(tour)) }) : ''), W / 2, 456, W - 240);
  // extra honours: every riddle right the first time, every badge won on the spot, the closing riddle
  const extra = [smartTour(tour) ? '⭐ ' + t('smartStar') : '', onSiteTour(tour) ? '📍 ' + t('onSiteAll') : '',
    finaleWon(tour) ? tour.kids.finale.icon + ' ' + pick(tour.kids.finale).badge : ''].filter(Boolean);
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
        b.onclick = () => { const tour = tours[k]; if (badgeCount(tour)) app.sheet.show(badgeBookView(app, tour)); else app.startTour(tour, null, { push: true }); };
      });
      body.append(h('div', { class: 'sec' }, list));
      // theme badges across tours: which landmarks are solved, which are still missing
      const ths = h('div', { class: 'sec' }, h('h3', null, ico('🧭'), ' ' + t('themesTitle')),
        h('p', { class: 'muted small', style: 'margin:0 0 8px', text: t('themesIntro') }));
      for (const th of THEMES) {
        const p = themeProgress(app, th), won = themeWon(app, th), tx = pick(th);
        if (!p.n) continue;
        const nm = (n) => { const lm = app.lmByName.get(n); return lm ? lmName(lm) : n; };
        ths.append(h('div', { class: 'tier theme' + (won ? ' won' : '') },
          h('span', { class: 'ico', 'aria-hidden': 'true', text: won ? th.icon : '🔒' }),
          h('div', { class: 'tx' }, h('b', { text: tx.badge }),
            h('div', { class: 'muted small', text: `${tx.what} · ${t('resOf', { n: p.got.length, m: p.n })}` }),
            h('ul', { class: 'themelms small' }, ...p.lms.map((n) => h('li', { class: p.got.includes(n) ? 'have' : '' },
              h('span', { 'aria-hidden': 'true', text: p.got.includes(n) ? '✔ ' : '○ ' }), nm(n),
              p.got.includes(n) ? null : h('span', { class: 'sr-only', text: ' (' + t('badgeMissing') + ')' })))))));
      }
      body.append(ths);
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
