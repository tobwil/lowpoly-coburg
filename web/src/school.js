// Schulmodus: a class walks one kids tour in groups, each group with a device of its own. The teacher page
// (/schule/, src/schule-page.js) makes one link per group:
//   /#klasse=<tour>&stufe=<1|2|3>&team=<name>&start=<stop number, from 1>&code=<4 digits>
// After the #, not the ?: that part of an address is never sent to the web server, so team name and code stay here.
// The link fixes tour and riddle level on the device. The teacher ends the class run with the code; it also ends
// by itself after MAX_H hours, so a parent's phone lent to a group goes back to normal on its own.
// Badges, marks, the closing riddle and the name on the certificate of a class run are kept apart from the child's
// own ones (kids.js stores them under "school:" keys), and nothing of it leaves the device.

import { track } from './analytics.js';
import { cleanTeam } from './school-teams.js';

export { TEAMS, cleanTeam } from './school-teams.js';

const K = 'coburg-school', NS = 'school:';
const MAX_H = 12;
const CLASS_LINK = /^#klasse=/;
const CODE_RE = /^\d{4}$/;

function get(key) { try { return localStorage.getItem(key); } catch { return null; } }
function set(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* storage unavailable */ } }

function read() {
  try {
    const s = JSON.parse(get(K) || 'null');
    if (!s || typeof s.tour !== 'string' || ![1, 2, 3].includes(s.level)) return null;
    return s;
  } catch { return null; }
}
function write() { set(K, state ? JSON.stringify(state) : null); }
/** drop everything of the class run (badges, marks, certificate name) */
function wipe() {
  try {
    // take the list first: removing an entry may reorder localStorage.key(n), and one would be skipped
    for (const key of Object.keys(localStorage)) if (key.startsWith(NS)) localStorage.removeItem(key);
  } catch { /* storage unavailable */ }
}

let state = read();
if (state && Date.now() - state.t0 > MAX_H * 3600e3) { state = null; write(); wipe(); }

// a group's link: start (or carry on with) the class run, then take it out of the address. The code is
// meant for the teacher only, and a reload or a shared link must not show it.
try {
  const q = new URLSearchParams(CLASS_LINK.test(location.hash) ? location.hash.slice(1) : '');
  const tour = q.get('klasse'), lv = +q.get('stufe');
  if (tour && /^[a-z0-9-]{1,40}$/.test(tour) && [1, 2, 3].includes(lv)) {
    const code = CODE_RE.test(q.get('code') || '') ? q.get('code') : '';
    const team = cleanTeam(q.get('team'));
    const start = Math.max(0, Math.min(99, (parseInt(q.get('start'), 10) || 1) - 1));
    const key = [tour, lv, code, team, start].join('|');
    if (!state || state.key !== key) { // a new class run (the same link scanned again carries on)
      wipe();
      state = { key, tour, level: lv, team, start, code, t0: Date.now(), done: 0 };
      write();
      if (team) set(NS + 'coburg-kidname', team);
      sessionStorage.removeItem('coburg-view'); // a view saved in this tab (main.js) must not win over the group's first stop
      track('Schulmodus', { tour, stufe: String(lv), start: String(start + 1) }); // never the team name or the code
    }
    history.replaceState(null, '', location.pathname + location.search + '#tour-' + tour);
  } else if (state && !location.hash) {
    // back on the device later: straight to the class tour, not the start page
    history.replaceState(null, '', location.pathname + location.search + '#tour-' + state.tour);
  }
  // the link opened in a tab where the map already runs changes only the hash: load the page afresh with it
  window.addEventListener('hashchange', () => { if (CLASS_LINK.test(location.hash)) location.reload(); });
} catch { /* no location or history (tests) */ }

/** the class run, or null: { tour, level, team, start (stop index), code, t0, done } */
export function school() { return state; }
/** the storage key for kids.js: in a class run its own, so a child's own badges stay as they were */
export function schoolKey(key) { return state ? NS + key : key; }
export function isSchoolTour(tour) { return !!(state && tour && tour.id === state.tour); }

/**
 * The order the group walks the stops in: from its start stop round to the one before it (a round tour lets the
 * groups begin at different stops). Without a class run, or for another tour, the usual order.
 */
export function stopOrder(tour) {
  const n = tour.stops.length;
  const s = isSchoolTour(tour) ? state.start % n : 0;
  return Array.from({ length: n }, (_, k) => (s + k) % n);
}
export function firstStop(tour) { return stopOrder(tour)[0]; }
export function lastStop(tour) { return stopOrder(tour)[tour.stops.length - 1]; }
/** the stop after / before i in the group's order, or -1 at the end / start */
export function nextStop(tour, i) { const o = stopOrder(tour), k = o.indexOf(i); return k >= 0 && k + 1 < o.length ? o[k + 1] : -1; }
export function prevStop(tour, i) { const o = stopOrder(tour), k = o.indexOf(i); return k > 0 ? o[k - 1] : -1; }
/** how far along the group is at stop i (1 … n) */
export function stepOf(tour, i) { return stopOrder(tour).indexOf(i) + 1; }

/** the group has finished: note the time once (for the result card) */
export function markDone() {
  if (!state || state.done) return;
  state.done = Date.now();
  write();
}
export function setTeam(name) {
  if (!state) return;
  state.team = cleanTeam(name);
  write();
  set(NS + 'coburg-kidname', state.team || null);
}
/** end the class run with the teacher's code (a run that came without a code ends without one) */
export function endSchool(code) {
  if (!state || (state.code && String(code).trim() !== state.code)) return false;
  state = null;
  write();
  wipe();
  return true;
}
