// Printouts for a class without devices, on the teacher page (/schule/): a Laufzettel per group (story to read
// aloud, the riddle of the chosen level to tick, a letter per answer; the right letters make the solution word),
// the solution sheet for the teacher, and a set of certificates for the whole class from a list of names.
// Everything is made from the riddles in tours.json; nothing new to write or record. German only, like the page.
import WORDS from './paper-words.json';
import { drawSignature, drawSeal } from './signature.js';

export const LEVEL_NAME = { 1: 'Knappe', 2: 'Wächter', 3: 'Türmer-Profi' };
export const LEVEL_ICON = { 1: '🐣', 2: '🛡️', 3: '🔭' };

/** the riddle of a stop at a level (as kids.js riddleOf, German): q, a, ok, hint; pics at level 1, pro at level 3 */
export function riddleAt(stop, lv) {
  const k = stop.kids, L = lv !== 2 && k.levels && k.levels[lv];
  if (!L) return { q: k.de.q, a: k.de.a, ok: k.ok, hint: k.de.hint };
  return { q: L.de.q, a: L.de.a, ok: L.ok, hint: L.de.hint, pics: L.pics, pro: L.de.pro };
}
/** the solution word of a tour, when there is one with a letter for each stop */
export function wordOf(tour) {
  const w = WORDS[tour.id];
  return typeof w === 'string' && w.length === tour.stops.length ? w : '';
}

// a small seeded random generator, so that the Laufzettel and the solution sheet always show the same letters
function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const ABC = 'ABCDEFGHIJKLMNOPRSTUW';
/** a letter for each answer of stop i: the right one carries the word's letter, the others random other letters */
export function lettersFor(tour, i, lv) {
  const r = riddleAt(tour.stops[i], lv), w = wordOf(tour);
  if (!w) return r.a.map((_, n) => 'ABCD'[n]);
  const rand = rng(`${tour.id}/${i}/${lv}`), used = new Set([w[i]]);
  return r.a.map((_, n) => {
    if (n === r.ok) return w[i];
    let c;
    do c = ABC[Math.floor(rand() * ABC.length)]; while (used.has(c));
    used.add(c);
    return c;
  });
}
/** the closing riddle at its level: the events shuffled (the same way each time) and their right places */
export function finaleAt(tour, lv) {
  const f = tour.kids.finale;
  if (!f || f.level !== lv) return null;
  const rand = rng(tour.id + '/fin'), idx = f.de.items.map((_, k) => k);
  for (let k = idx.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [idx[k], idx[j]] = [idx[j], idx[k]]; }
  if (idx.every((v, k) => v === k)) idx.reverse(); // never already in order
  return { items: idx.map((k) => ({ text: f.de.items[k], place: k + 1, year: f.years && f.years[k] })), hint: f.de.hint, badge: f.de.badge, icon: f.icon };
}

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

/** the Laufzettel of one group: read aloud, tick, the letters into the boxes at the end */
export function laufzettel(tour, lv, team) {
  const w = wordOf(tour), fin = finaleAt(tour, lv);
  const head = el('header', { class: 'lzhead' },
    el('p', { class: 'lzteam', text: team ? `Laufzettel · Team ${team}` : 'Laufzettel' }),
    el('p', {}, el('b', { text: tour.kids.de.title }), ` · Rätsel-Stufe ${LEVEL_ICON[lv]} ${LEVEL_NAME[lv]}`),
    el('p', { class: 'small', text: 'So geht es: An jeder Station liest ein Erwachsener den Text vor. Dann löst ihr das Rätsel und kreuzt eine Antwort an. ' +
      (w ? 'Den Buchstaben neben eurer Antwort schreibt ihr unten in das Kästchen mit der Nummer der Station.' : '') }));
  const stations = tour.stops.map((stop, i) => {
    const r = riddleAt(stop, lv), letters = lettersFor(tour, i, lv);
    return el('section', { class: 'lzstop' },
      el('h3', { text: `Station ${i + 1}: ${stop.lm}` }),
      el('p', { class: 'lzread' }, el('span', { class: 'lzlabel', text: 'Vorlesen: ' }), stop.kids.de.text),
      r.pro ? el('p', { class: 'lzpro' }, el('b', { text: 'Profi-Wissen: ' }), r.pro) : null,
      el('p', { class: 'lzq', text: r.q }),
      el('ul', { class: 'lzans' + (r.pics ? ' pics' : '') }, r.a.map((a, n) => el('li', {},
        el('span', { class: 'box', 'aria-hidden': 'true' }), r.pics ? el('span', { class: 'pic', text: r.pics[n] }) : null,
        el('span', { class: 'txt', text: a }), w ? el('span', { class: 'let', text: letters[n] }) : null))));
  });
  const finale = fin ? el('section', { class: 'lzstop lzfin' },
    el('h3', { text: `Abschlussrätsel ${fin.icon}` }),
    el('p', { class: 'lzq', text: 'Bringt die Ereignisse in die richtige Reihenfolge: Schreibt 1 vor das älteste, 4 vor das jüngste.' }),
    el('ul', { class: 'lzans' }, fin.items.map((it) => el('li', {}, el('span', { class: 'box num', 'aria-hidden': 'true' }), el('span', { class: 'txt', text: it.text }))))) : null;
  const sol = w ? el('section', { class: 'lzword' },
    el('p', { class: 'lzq', text: 'Euer Lösungswort' }),
    el('div', { class: 'cells' }, [...w].map((_, i) => el('span', { class: 'cell' }, el('small', { text: String(i + 1) })))),
    el('p', { class: 'small', text: 'Mit dem Lösungswort gibt es die Urkunde auch in MiniCoburg: Touren öffnen, „Für Kinder“ anhaken, „Lösungswort eingeben“.' })) : null;
  return el('div', { class: 'lz' }, head, stations, finale, sol);
}

/** the solution sheet for the teacher: right answer, its letter and the hint per stop, the word, the closing riddle */
export function loesungsblatt(tour, lv) {
  const w = wordOf(tour), fin = finaleAt(tour, lv);
  return el('div', { class: 'lz lsg' },
    el('header', { class: 'lzhead' },
      el('p', { class: 'lzteam', text: 'Lösungsblatt für die Lehrkraft' }),
      el('p', {}, el('b', { text: tour.kids.de.title }), ` · Rätsel-Stufe ${LEVEL_ICON[lv]} ${LEVEL_NAME[lv]}`),
      w ? el('p', { class: 'lzwordsol' }, 'Lösungswort: ', el('b', { text: w })) : null),
    tour.stops.map((stop, i) => {
      const r = riddleAt(stop, lv), letters = lettersFor(tour, i, lv);
      return el('section', { class: 'lzstop' },
        el('h3', { text: `Station ${i + 1}: ${stop.lm}` }),
        r.pro ? el('p', { class: 'small' }, el('b', { text: 'Profi-Wissen: ' }), r.pro) : null,
        el('p', { class: 'lzq', text: r.q }),
        el('ul', { class: 'lzans sol' }, r.a.map((a, n) => el('li', { class: n === r.ok ? 'right' : '' },
          el('span', { class: 'mark', text: n === r.ok ? '✔' : '' }), el('span', { class: 'txt', text: a }), w ? el('span', { class: 'let', text: letters[n] }) : null))),
        el('p', { class: 'small' }, el('b', { text: 'Tipp: ' }), r.hint));
    }),
    fin ? el('section', { class: 'lzstop' },
      el('h3', { text: `Abschlussrätsel ${fin.icon} (Abzeichen „${fin.badge}“)` }),
      el('ol', {}, [...fin.items].sort((a, b) => a.place - b.place).map((it) => el('li', { text: it.text + (it.year ? ` (${it.year})` : '') }))),
      el('p', { class: 'small' }, el('b', { text: 'Tipp: ' }), fin.hint)) : null);
}

// ---------------------------------------------------------------- certificates for the whole class
const serif = 'Georgia, "Times New Roman", serif';
const emoji = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

/** one certificate (A4 landscape), as on the map, with every badge of the tour; who: a child's or a team's name */
export function classCert(tour, lv, who, line) {
  const W = 1600, H = 1131;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const ink = '#2b2622', accent = '#b4513a', paper = '#fbf6ec', muted = '#6b6258';
  g.fillStyle = paper; g.fillRect(0, 0, W, H);
  g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(62, 62, W - 124, H - 124);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = accent; g.font = `bold 84px ${serif}`;
  g.fillText('Türmer-Urkunde', W / 2, 172);
  g.fillStyle = ink; g.font = `30px ${serif}`;
  g.fillText('Türmer Hannes vom Spitaltor bestätigt:', W / 2, 236);
  g.font = `bold 68px ${serif}`;
  g.fillText(who, W / 2, 328, W - 240);
  g.lineWidth = 2; g.beginPath(); g.moveTo(380, 352); g.lineTo(W - 380, 352); g.stroke();
  g.font = `34px ${serif}`;
  g.fillText(`hat den Rundgang „${tour.kids.de.title}“ gemeistert`, W / 2, 410, W - 240);
  g.fillText(`und alle ${tour.stops.length} Rätsel gelöst. Rätsel-Stufe: ${LEVEL_NAME[lv]}.`, W / 2, 456, W - 240);
  if (line) { g.fillStyle = accent; g.font = `italic 28px ${serif}`; g.fillText(line, W / 2, 498, W - 240); g.fillStyle = ink; }
  const stops = tour.stops, rows = stops.length > 6 ? 2 : 1, perRow = Math.ceil(stops.length / rows);
  const cellW = Math.min(230, (W - 220) / perRow), rowH = 190, top = rows === 1 ? 590 : 508; // two rows must end above the signature
  stops.forEach((stop, k) => {
    const r = Math.floor(k / perRow), inRow = r === rows - 1 ? stops.length - perRow * r : perRow;
    const x = W / 2 + ((k % perRow) - (inRow - 1) / 2) * cellW, y = top + r * rowH;
    g.beginPath(); g.arc(x, y + 46, 44, 0, Math.PI * 2);
    g.fillStyle = '#f3e2c4'; g.fill(); g.lineWidth = 4; g.strokeStyle = accent; g.stroke();
    g.font = `50px ${emoji}`; g.textBaseline = 'middle'; g.fillStyle = ink;
    g.fillText(stop.kids.icon, x, y + 49);
    g.textBaseline = 'alphabetic'; g.font = `bold 22px ${serif}`;
    g.fillText(stop.kids.de.badge, x, y + 122, cellW - 12);
    g.fillStyle = muted; g.font = `italic 18px ${serif}`;
    g.fillText(stop.lm, x, y + 148, cellW - 12);
  });
  const date = new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  g.fillStyle = ink; g.font = `30px ${serif}`; g.textAlign = 'left';
  g.fillText('Coburg, ' + date, 170, 1000);
  drawSeal(g, 840, 968, 76, 'TÜRMER · SPITALTOR · COBURG · ');
  g.strokeStyle = ink; g.lineWidth = 2;
  g.beginPath(); g.moveTo(W - 540, 1004); g.lineTo(W - 170, 1004); g.stroke();
  drawSignature(g, W - 500, 974, 1.5);
  g.fillStyle = muted; g.textAlign = 'center'; g.font = `24px ${serif}`;
  g.fillText('Türmer vom Spitaltor', W - 355, 1038);
  return c;
}

/** one certificate for the whole class (for the classroom wall): the class, its teams and every badge of the tour */
export function classWallCert(tour, lv, cls, teams) {
  const W = 1600, H = 1131;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const ink = '#2b2622', accent = '#b4513a', paper = '#fbf6ec', gold = '#c9a227';
  g.fillStyle = paper; g.fillRect(0, 0, W, H);
  g.strokeStyle = gold; g.lineWidth = 14; g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(66, 66, W - 132, H - 132);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = accent; g.font = `bold 84px ${serif}`;
  g.fillText('Klassen-Urkunde', W / 2, 172);
  g.fillStyle = ink; g.font = `30px ${serif}`;
  g.fillText('Türmer Hannes vom Spitaltor bestätigt:', W / 2, 236);
  g.font = `bold 60px ${serif}`;
  g.fillText(cls || 'Die ganze Klasse', W / 2, 322, W - 240);
  g.lineWidth = 2; g.beginPath(); g.moveTo(340, 346); g.lineTo(W - 340, 346); g.stroke();
  g.font = `34px ${serif}`;
  g.fillText(`hat den Rundgang „${tour.kids.de.title}“ gemeistert,`, W / 2, 404, W - 240);
  g.fillText(`alle ${tour.stops.length} Rätsel gelöst, in der Rätsel-Stufe ${LEVEL_NAME[lv]}.`, W / 2, 450, W - 240);
  // the teams, as medals in one or two rows
  const n = teams.length, rows = n > 6 ? 2 : 1, perRow = Math.ceil(n / rows);
  const cellW = Math.min(220, (W - 240) / perRow), top = rows === 1 ? 540 : 506;
  g.font = `italic 26px ${serif}`; g.fillStyle = accent;
  g.fillText(n === 1 ? 'mit dem Team' : `mit den ${n} Teams`, W / 2, top - 22);
  teams.forEach((name, k) => {
    const r = Math.floor(k / perRow), inRow = r === rows - 1 ? n - perRow * r : perRow;
    const x = W / 2 + ((k % perRow) - (inRow - 1) / 2) * cellW, y = top + r * 160;
    g.beginPath(); g.arc(x, y + 50, 46, 0, Math.PI * 2);
    g.fillStyle = '#f7e7b0'; g.fill(); g.lineWidth = 5; g.strokeStyle = gold; g.stroke();
    g.font = `50px ${emoji}`; g.textBaseline = 'middle'; g.fillStyle = ink;
    g.fillText('🏅', x, y + 53);
    g.textBaseline = 'alphabetic'; g.font = `bold 24px ${serif}`;
    g.fillText(name, x, y + 130, cellW - 12);
  });
  // the badges of the tour, small, in a line above the date
  const icons = tour.stops.map((s) => s.kids.icon).join('  ');
  g.font = `34px ${emoji}`; g.fillText(icons, W / 2, rows === 1 ? 800 : 846, W - 240); // two rows of teams: still above the signature
  const date = new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  g.fillStyle = ink; g.font = `30px ${serif}`; g.textAlign = 'left';
  g.fillText('Coburg, ' + date, 170, 1000);
  drawSeal(g, 840, 968, 76, 'TÜRMER · SPITALTOR · COBURG · ');
  g.strokeStyle = ink; g.lineWidth = 2;
  g.beginPath(); g.moveTo(W - 540, 1004); g.lineTo(W - 170, 1004); g.stroke();
  drawSignature(g, W - 500, 974, 1.5);
  g.fillStyle = '#6b6258'; g.textAlign = 'center'; g.font = `24px ${serif}`;
  g.fillText('Türmer vom Spitaltor', W - 355, 1038);
  return c;
}
