// The teacher page /schule/ (schule/index.html): choose a kids tour, a riddle level and the groups, and print a sheet
// per group with its QR code plus an overview with the teacher's code. The QR codes are links that start the
// Schulmodus on the group's device (src/school.js). Nothing is sent anywhere: the choices stay in this browser.
import qrcode from 'qrcode-generator';
import { TEAMS, cleanTeam } from './school-teams.js';
import { track } from './analytics.js';
import { laufzettel, loesungsblatt, classCert, classWallCert } from './laufzettel.js';

const DATA = '/data/';
const K_PLAN = 'coburg-schule-plan';
const LEVELS = { 1: '🐣 Knappe', 2: '🛡️ Wächter', 3: '🔭 Türmer-Profi' };
// a tour counts as a round when its last stop is this close to the first: then groups can begin at different stops
const ROUND_M = 300;
// minutes per stop (story, riddle, a look around) by level, and walking speed of a group of children
const STOP_MIN = { 1: 7, 2: 8, 3: 10 };
const KMH = 2.5;
const WC_M = 200; // toilets this close to a stop are listed
// longer tours spread over the whole town (the royals, the towers): better played on the map in the classroom
const FAR_M = 5000;
const far = (tour) => walkM(tour) > FAR_M;

const $ = (s) => document.querySelector(s);
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v; // only for the QR code's SVG, which the library writes
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
const newCode = () => String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000));
const km = (m) => (Math.round(m / 100) / 10).toLocaleString('de-DE');

function walkM(tour) {
  let m = 0;
  for (const leg of tour.path || []) for (let i = 2; i + 1 < leg.length; i += 2) m += Math.hypot(leg[i] - leg[i - 2], leg[i + 1] - leg[i - 1]);
  return m;
}
function minutes(tour, lv) {
  const walk = far(tour) ? 0 : (walkM(tour) / 1000 / KMH) * 60;
  return Math.round((walk + tour.stops.length * STOP_MIN[lv]) / 15) * 15;
}
function hours(min) {
  const h = Math.floor(min / 60), m = min % 60;
  const frac = { 0: '', 15: '¼', 30: '½', 45: '¾' }[m];
  if (!h) return `${min} Minuten`;
  return `${h}${frac} Stunde${h > 1 || frac ? 'n' : ''}`;
}

let tours = [], labels = new Map(), toilets = [];
let plan = { tour: '', level: 2, groups: 5, teams: [], stagger: true, code: newCode() };
try { plan = { ...plan, ...JSON.parse(get(K_PLAN) || '{}') }; } catch { /* a broken plan: start afresh */ }
const save = () => put(K_PLAN, JSON.stringify(plan));

const tourOf = () => tours.find((x) => x.id === plan.tour) || tours[0];
const lmOf = (stop) => labels.get(stop.lm);
function isRound(tour) {
  const a = lmOf(tour.stops[0]), b = lmOf(tour.stops[tour.stops.length - 1]);
  return !!(a && b && Math.hypot(a.x - b.x, a.z - b.z) <= ROUND_M);
}
const teamName = (g) => cleanTeam(plan.teams[g]) || TEAMS[g % TEAMS.length];
/** the stop a group begins at: spread over the tour when the groups go round, else all at the first */
function startOf(tour, g) { return plan.stagger && isRound(tour) ? Math.floor((g * tour.stops.length) / plan.groups) % tour.stops.length : 0; }

function link(tour, g) {
  // after the #, so that team name and code are not sent to the web server (src/school.js)
  const q = new URLSearchParams({ klasse: tour.id, stufe: String(plan.level), team: teamName(g), start: String(startOf(tour, g) + 1), code: plan.code });
  return `${location.origin}/#${q}`;
}
function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
}
/** toilets near the stops of a tour, with the stop they are next to */
function toiletsFor(tour) {
  const out = [];
  for (const p of toilets) {
    let best = -1, bestD = WC_M;
    tour.stops.forEach((s, i) => { const lm = lmOf(s); if (!lm) return; const d = Math.hypot(lm.x - p.x, lm.z - p.z); if (d < bestD) { bestD = d; best = i; } });
    if (best >= 0) out.push({ p, i: best, d: bestD });
  }
  return out.sort((a, b) => a.i - b.i || a.d - b.d);
}

// ---------------------------------------------------------------- the form
function renderTours() {
  const box = $('#tours');
  box.replaceChildren(...tours.map((tour) => {
    const k = tour.kids.de, m = walkM(tour);
    const input = el('input', { type: 'radio', name: 'tour', value: tour.id, checked: tour.id === tourOf().id, onchange: () => { plan.tour = tour.id; save(); update(); } });
    return el('label', { class: 'opt' }, input, el('span', {},
      el('b', { text: k.title }), tour.year ? el('span', { class: 'muted small', text: ` · Stadt um ${tour.year}` }) : null, el('br'),
      el('span', { class: 'small', text: `${tour.stops.length} Stationen · ${km(m)} km · ${isRound(tour) ? 'Rundweg · ' : ''}Start: ${tour.stops[0].lm}` }),
      far(tour) ? el('span', { class: 'small', text: ' · zu weit zu Fuß, gut für das Klassenzimmer' }) : null, el('br'),
      el('span', { class: 'muted small', text: k.intro })));
  }));
}
function renderGroups() {
  const sel = $('#groups');
  if (!sel.options.length) for (let n = 1; n <= 10; n++) sel.append(el('option', { value: String(n), text: String(n) }));
  sel.value = String(plan.groups);
  const box = $('#teams');
  box.replaceChildren(...Array.from({ length: plan.groups }, (_, g) => el('label', { class: 'team' },
    el('span', { class: 'small', text: `Gruppe ${g + 1}` }),
    el('input', { type: 'text', maxlength: '24', value: plan.teams[g] || '', placeholder: TEAMS[g % TEAMS.length], 'aria-label': `Team-Name der Gruppe ${g + 1}`,
      oninput: (e) => { plan.teams[g] = e.target.value; save(); renderOut(); } }))));
}
function renderStagger() {
  const tour = tourOf(), round = isRound(tour);
  $('#stagger').checked = plan.stagger;
  $('#stagger').disabled = !round;
  $('#staggerHint').textContent = round
    ? 'Die Tour ist ein Rundweg. Jede Gruppe läuft einmal herum und hört an der Station vor ihrem Start auf. So stehen nicht alle Gruppen gleichzeitig an derselben Station.'
      + (plan.groups > tour.stops.length ? ` Bei mehr als ${tour.stops.length} Gruppen beginnen manche zusammen.` : '')
    : far(tour) ? 'Diese Tour spielen Sie am besten im Klassenzimmer, alle Gruppen beginnen an der ersten Station.'
    : 'Diese Tour ist kein Rundweg, alle Gruppen beginnen an der ersten Station. Lassen Sie die Gruppen am besten im Abstand von 5 Minuten starten.';
}

// ---------------------------------------------------------------- result: links, QR codes and the printout
function renderOut() {
  const tour = tourOf();
  if (!tour) return;
  const min = minutes(tour, plan.level), wcs = toiletsFor(tour);
  const rows = Array.from({ length: plan.groups }, (_, g) => {
    const s = startOf(tour, g), url = link(tour, g);
    const copy = el('button', { type: 'button', class: 'btn small light', text: 'Link kopieren', onclick: async (e) => {
      try { await navigator.clipboard.writeText(url); e.target.textContent = 'Kopiert'; } catch { prompt('Link für die Gruppe', url); }
    } });
    return el('tr', {},
      el('td', {}, el('b', { text: `Team ${teamName(g)}` })),
      el('td', { text: `Station ${s + 1}: ${tour.stops[s].lm}` }),
      el('td', { class: 'qr', html: qrSvg(url) }),
      el('td', {}, copy));
  });
  $('#out').replaceChildren(
    el('h2', { text: '4. Ihre Klassentour' }),
    el('div', { class: 'facts' },
      el('p', {}, el('b', { text: tour.kids.de.title }), ` · ${LEVELS[plan.level]} · ${plan.groups} ${plan.groups === 1 ? 'Gruppe' : 'Gruppen'}`),
      el('p', { text: far(tour)
        ? `${tour.stops.length} Stationen, verteilt über die ganze Stadt (${km(walkM(tour))} km). Diese Tour spielen Sie am besten im Klassenzimmer an der Tafel oder auf Tablets, ohne hinzulaufen. Dauer etwa ${hours(min)}.`
        : `${tour.stops.length} Stationen, etwa ${km(walkM(tour))} km zu Fuß. Dauer etwa ${hours(min)} ohne Pausen.` }),
      el('p', {}, 'Lehrer-Code zum Beenden: ', el('b', { class: 'code', text: plan.code }), ' ',
        el('button', { type: 'button', class: 'link small', text: 'neuen Code würfeln', onclick: () => { plan.code = newCode(); save(); renderOut(); } })),
      el('p', { class: 'muted small', text: 'Der Code steht nur auf Ihrer Übersicht, nicht auf den Gruppenblättern. Ein neuer Code beginnt auf jedem Gerät eine neue Klassentour.' })),
    el('table', { class: 'groups' }, el('thead', {}, el('tr', {}, el('th', { text: 'Gruppe' }), el('th', { text: 'Beginnt bei' }), el('th', { text: 'QR-Code' }), el('th', { text: 'Link' }))), el('tbody', {}, rows)),
    el('p', { class: 'actions' },
      el('button', { type: 'button', class: 'btn primary', text: '🖨 Gruppenblätter und Übersicht drucken', onclick: () => {
        printOut('gruppen');
      } }),
      el('a', { class: 'btn light', href: `/?stufe=${plan.level}#tour-${tour.id}`, target: '_blank', rel: 'noopener', text: 'Tour vorher ansehen' })),
    el('h3', { text: 'Toiletten an der Strecke' }),
    wcs.length ? el('ul', {}, wcs.map((w) => el('li', { text: `bei Station ${w.i + 1} (${tour.stops[w.i].lm}): ${w.p.n}${w.p.hrs && w.p.hrs.de ? ', ' + w.p.hrs.de.join(', ') : ''}` })))
      : el('p', { class: 'muted', text: 'Keine öffentliche Toilette in der Nähe der Stationen bekannt.' }));
  renderPrint();
}

/** the printout: the overview for the teacher, then one sheet per group (two to a page) */
function renderPrint() {
  const tour = tourOf();
  if (!tour) return;
  const min = minutes(tour, plan.level), wcs = toiletsFor(tour);
  const over = el('section', { class: 'pover' },
    el('h1', { text: 'Klassentour mit Türmer Hannes' }),
    el('p', {}, el('b', { text: tour.kids.de.title }), ` · Stufe ${LEVELS[plan.level]} · ${tour.stops.length} Stationen · etwa ${km(walkM(tour))} km · etwa ${hours(min)}`),
    el('p', { class: 'pcode' }, 'Lehrer-Code zum Beenden des Schulmodus: ', el('b', { text: plan.code })),
    el('table', { class: 'groups' }, el('thead', {}, el('tr', {}, el('th', { text: 'Gruppe' }), el('th', { text: 'Beginnt bei' }), el('th', { text: 'Ergebnis (Abzeichen · 1. Versuch · Zeit)' }))),
      el('tbody', {}, Array.from({ length: plan.groups }, (_, g) => el('tr', {}, el('td', { text: `Team ${teamName(g)}` }), el('td', { text: `Station ${startOf(tour, g) + 1}: ${tour.stops[startOf(tour, g)].lm}` }), el('td', { text: '' }))))),
    el('h2', { text: 'Stationen' }),
    el('ol', {}, tour.stops.map((s) => el('li', { text: s.lm }))),
    wcs.length ? el('p', { text: 'Toiletten: ' + wcs.map((w) => `${w.p.n} (bei Station ${w.i + 1})`).join('; ') }) : null,
    el('p', { class: 'small', text: 'So beenden Sie den Schulmodus auf einem Gerät: Touren öffnen, „Schulmodus beenden“ antippen, den Code eingeben. Sonst endet er von selbst nach 12 Stunden.' }));
  const sheets = Array.from({ length: plan.groups }, (_, g) => {
    const s = startOf(tour, g);
    return el('section', { class: 'pgroup' + (g % 2 ? ' pbreak' : '') }, // two groups to a page
      el('div', { class: 'ptext' },
        el('p', { class: 'pteam', text: `Team ${teamName(g)}` }),
        el('p', {}, el('b', { text: tour.kids.de.title }), el('br'), `Rätsel-Stufe ${LEVELS[plan.level]}`),
        el('p', {}, 'Ihr beginnt bei ', el('b', { text: `Station ${s + 1}: ${tour.stops[s].lm}` })),
        el('ol', { class: 'small' },
          el('li', { text: 'Den QR-Code mit der Kamera des Handys scannen.' }),
          el('li', { text: far(tour) ? 'Ton an. Die Karte fliegt von Station zu Station.' : 'Ton an. Unten auf „Standort“ tippen und den Standort erlauben.' }),
          el('li', { text: 'Hannes erzählt, ihr löst das Rätsel. Dann geht es zur nächsten Station.' }),
          el('li', { text: 'Am Ende zeigt ihr eurer Lehrkraft die Ergebniskarte.' }))),
      el('div', { class: 'pqr', html: qrSvg(link(tour, g)) }));
  });
  pageSize(false);
  $('#print').replaceChildren(over, ...sheets);
}

// ---------------------------------------------------------------- printing: group sheets, Laufzettel, solution sheet, certificates
// what is printed goes into #print (the only thing shown when printing); certificates are printed in landscape
function pageSize(landscape) {
  let st = document.getElementById('pageSize');
  if (!st) { st = el('style', { id: 'pageSize' }); document.head.append(st); }
  st.textContent = landscape ? '@media print { @page { size: A4 landscape; margin: 0; } }' : '@media print { @page { size: A4; margin: 12mm; } }';
}
async function printOut(kind) {
  const tour = tourOf();
  if (!tour) return;
  const box = $('#print');
  if (kind === 'gruppen') renderPrint();
  else if (kind === 'laufzettel') box.replaceChildren(...Array.from({ length: plan.groups }, (_, g) => laufzettel(tour, plan.level, teamName(g))));
  else if (kind === 'loesung') box.replaceChildren(loesungsblatt(tour, plan.level));
  else if (kind === 'urkunden') {
    const names = $('#certNames').value.split('\n').map((x) => cleanName(x)).filter(Boolean);
    if (!names.length) { $('#certMsg').textContent = 'Bitte zuerst Namen eintragen.'; $('#certNames').focus(); return; }
    $('#certMsg').textContent = `${names.length} ${names.length === 1 ? 'Urkunde wird' : 'Urkunden werden'} vorbereitet …`;
    const line = cleanName($('#certLine').value, 60);
    const imgs = names.map((n) => el('img', { class: 'pcert', alt: `Urkunde für ${n}`, src: classCert(tour, plan.level, n, line).toDataURL('image/jpeg', 0.9) }));
    box.replaceChildren(...imgs);
    await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
    $('#certMsg').textContent = '';
  } else if (kind === 'klasse') {
    const teams = Array.from({ length: plan.groups }, (_, g) => 'Team ' + teamName(g));
    const img = el('img', { class: 'pcert', alt: 'Klassen-Urkunde', src: classWallCert(tour, plan.level, cleanName($('#certLine').value, 60), teams).toDataURL('image/jpeg', 0.9) });
    box.replaceChildren(img);
    await img.decode().catch(() => {});
  }
  pageSize(kind === 'urkunden' || kind === 'klasse');
  // only what was chosen and how many, never names
  track('Schulseite gedruckt', { art: kind, tour: tour.id, stufe: String(plan.level), gruppen: String(plan.groups) });
  window.print();
}
const cleanName = (s, n = 70) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

function update() { renderStagger(); renderOut(); }

async function init() {
  const [tl, meta, poi] = await Promise.all([fetch(DATA + 'tours.json'), fetch(DATA + 'meta.json'), fetch(DATA + 'poi.json')].map((p) => p.then((r) => r.json())));
  tours = tl.filter((x) => x.kids && x.kids.de);
  labels = new Map(meta.labels.map((l) => [l.name, l]));
  toilets = (poi.items || []).filter((p) => p.c === 'toilets');
  plan.groups = Math.max(1, Math.min(10, +plan.groups || 5));
  if (![1, 2, 3].includes(+plan.level)) plan.level = 2;
  plan.level = +plan.level;
  for (const r of document.querySelectorAll('input[name=stufe]')) {
    r.checked = +r.value === plan.level;
    r.addEventListener('change', () => { plan.level = +r.value; save(); renderOut(); });
  }
  $('#groups').addEventListener('change', (e) => { plan.groups = +e.target.value; save(); renderGroups(); update(); });
  $('#stagger').addEventListener('change', (e) => { plan.stagger = e.target.checked; save(); renderOut(); });
  $('#printLz').addEventListener('click', () => printOut('laufzettel'));
  $('#printLsg').addEventListener('click', () => printOut('loesung'));
  $('#printCerts').addEventListener('click', () => printOut('urkunden'));
  $('#printWall').addEventListener('click', () => printOut('klasse'));
  $('#certTeams').addEventListener('click', () => {
    $('#certNames').value = Array.from({ length: plan.groups }, (_, g) => 'Team ' + teamName(g)).join('\n');
    $('#certNames').focus();
  });
  renderTours();
  renderGroups();
  update();
}
init().catch((e) => { $('#tours').replaceChildren(el('p', { class: 'err', text: 'Die Touren konnten nicht geladen werden: ' + e.message })); });
