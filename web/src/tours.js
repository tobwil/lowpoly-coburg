// Guided tours: the camera flies from stop to stop; texts can be read aloud with the browser's speech synthesis.
import { t, pick, lang } from './i18n.js';
import { h, ico } from './sheet.js';
import { lmName } from './places.js';
import { track } from './analytics.js';
import { existsIn } from './timetravel.js';
import { TODAY } from './eras.js';
import { kidsOn, setKidsOn, kidsActive, kidsSpeech, kidsRecording, kidsLevel, setKidsLevel, hasLevels, LEVELS, levelName, riddleCard, badgeBookView, badgeCount, badgeTotal, passView, passBadges, passTotal, allBadges, smartTour } from './kids.js';
import { paperView, PAPER_URL } from './paper.js';
import { school, isSchoolTour, nextStop, prevStop, lastStop, stepOf } from './school.js';
import { schoolBox, schoolLine, resultCard } from './school-ui.js';
import { classResult, resumeStop } from './kids.js';

const AUDIO_BASE = import.meta.env.BASE_URL;
export const SCHOOL_URL = import.meta.env.BASE_URL + 'schule/';
const speech = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
// Spoken spelling for the browser voice (fallback without a recording), as PRONOUNCE in pipeline/tts.py:
// Veste like "Feste", St. Moriz like "Moritz", HUK like "hook" (not spelled out), Theatre in English, Torturm as Tor-Turm, Callenberg with K, Turner (gymnasts), Ruggaber and Hauptpost in German.
const spoken = (text, lang) => {
  text = text.replace(/\bVeste\b/g, 'Feste').replace(/\bMoriz\b/g, 'Moritz').replace(/\bRittersteich\b/g, 'Ritters-Teich').replace(/\bActien\b/g, 'Aktien').replace(/\bKiliansturm\b/g, 'Kilians-Turm');
  return lang === 'en' ? text.replace(/\bHUK\b/g, 'Hook').replace(/\bSchnauß/g, 'Schnauss') : text.replace(/\bHUK\b/g, 'Huhk').replace(/\bTheatre\b/g, 'Thiäter').replace(/\bTorturm\b/g, 'Tor-Turm').replace(/\bCallenberg/g, 'Kallenberg').replace(/\bTurner\b/g, 'Turrner').replace(/\bRuggaber\b/g, 'Ruckgaber').replace(/\bHauptpost\b/g, 'Hauptposst');
};

// a tenth of a second of silence: played on the first tap so that the browser lets the tour play
// later on its own (iOS allows a media element to start without a tap only once a tap has started it)
function silentWav() {
  const n = 800, b = new Uint8Array(44 + n);
  const v = new DataView(b.buffer);
  const str = (o, x) => { for (let k = 0; k < x.length; k++) b[o + k] = x.charCodeAt(k); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
  b.fill(128, 44);
  let bin = '';
  for (const x of b) bin += String.fromCharCode(x);
  return 'data:audio/wav;base64,' + btoa(bin);
}

/**
 * How far you are from a stop, measured to the edge of the landmark (the circle around its footprint)
 * rather than to the label: at the Veste or the Ehrenburg you never get within a few metres of the
 * middle. Very large areas (the Hofgarten) count with at most 130 m around their middle.
 */
export const ARRIVE_M = 30;
export function stopDistance(loc, lm) {
  const [cx, cz, r] = lm.fit || [lm.x, lm.z, 5];
  const edge = Math.max(0, loc.distanceTo(cx, cz) - Math.min(r, 130));
  return Math.min(edge, loc.distanceTo(lm.x, lm.z));
}

function voiceFor(l) {
  if (!speech) return null;
  const voices = speech.getVoices();
  const want = l === 'en' ? ['en-GB', 'en-IE', 'en-AU', 'en-US', 'en'] : ['de-DE', 'de-AT', 'de-CH', 'de'];
  for (const w of want) {
    const v = voices.find((x) => x.lang && x.lang.replace('_', '-').startsWith(w));
    if (v) return v;
  }
  return null;
}

/** walking distance of a tour in km (one decimal, in the page language), from the routed legs */
function walkKm(tour) {
  if (!tour.path) return '';
  let m = 0;
  for (const leg of tour.path) for (let i = 2; i + 1 < leg.length; i += 2) m += Math.hypot(leg[i] - leg[i - 2], leg[i + 1] - leg[i - 1]);
  if (m < 100) return '';
  return (Math.round(m / 100) / 10).toLocaleString(lang === 'en' ? 'en-GB' : 'de-DE');
}

/** the riddle level (kids.js): three buttons as a radio group, and which tours have the other levels yet (while not all do) */
function levelPicker(app) {
  const cur = kidsLevel();
  const kidsTours = app.tours.filter((x) => x.kids), with3 = kidsTours.filter(hasLevels);
  const pickL = (n) => { setKidsLevel(n); track('Rätselstufe', { stufe: String(n) }); app.sheet.render(); };
  const btns = LEVELS.map((L) => h('button', { class: 'lvbtn' + (L.n === cur ? ' on' : ''), role: 'radio', 'aria-checked': String(L.n === cur), tabindex: L.n === cur ? '0' : '-1',
    on: { click: () => pickL(L.n), keydown: (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const n = ((L.n - 1 + d + 3) % 3) + 1;
      pickL(n);
      const el = document.querySelector(`.levels [data-n="${n}"]`);
      if (el) el.focus();
    } }, 'data-n': String(L.n) },
  h('span', { class: 'ic', 'aria-hidden': 'true', text: L.icon }), h('b', { text: levelName(L.n) }), h('span', { class: 'for', text: t('lvFor_' + L.key) })));
  return h('div', { class: 'levelbox', style: 'margin-top:8px' },
    h('div', { id: 'lvTitle', class: 'small', style: 'font-weight:bold;margin-bottom:4px', text: t('levelTitle') }),
    h('div', { class: 'levels', role: 'radiogroup', 'aria-labelledby': 'lvTitle' }, ...btns),
    cur !== 2 && with3.length && with3.length < kidsTours.length ? h('div', { class: 'muted small', style: 'margin-top:4px', text: t('levelSome', { lv: levelName(cur), tours: with3.map((x) => pick(x.kids).title).join(', ') }) }) : null);
}

export function toursListView(app) {
  return {
    key: 'tours',
    title: () => t('tours'),
    render(body) {
      body.append(h('div', { class: 'sec muted small', text: t('toursIntro') }));
      if (school()) body.append(schoolBox(app)); // a class run (school.js): tour and level are set by the teacher
      else if (app.tours.some((x) => x.kids)) {
        body.append(h('div', { class: 'sec kidsswitch' },
          h('label', { class: 'check', style: 'display:flex;gap:8px;align-items:center;cursor:pointer;font-weight:bold' },
            h('input', { type: 'checkbox', checked: kidsOn(), on: { change: (e) => { setKidsOn(e.target.checked); track('Kindermodus', { an: e.target.checked ? 'ja' : 'nein' }); app.sheet.render(); } } }),
            ico('🧒'), ' ' + t('kidsMode')),
          h('div', { class: 'muted small', style: 'margin-top:2px', text: t('kidsModeHint') }),
          kidsOn() ? levelPicker(app) : null,
          kidsOn() ? h('button', { class: 'btn', style: 'margin-top:8px', on: { click: () => app.sheet.show(passView(app)) } }, ico('🎒'), ' ' + t('passBtn', { n: passBadges(app), m: passTotal(app) })) : null,
          // the printable riddle map and its solution word (paper.js)
          h('div', { class: 'actions', style: 'margin-top:8px' },
            h('a', { class: 'btn', href: PAPER_URL, target: '_blank', rel: 'noopener', on: { click: () => track('Rätselkarte geöffnet') } }, ico('🖨'), ' ' + t('paperOpen')),
            h('button', { class: 'btn', on: { click: () => app.sheet.show(paperView(app)) } }, ico('🔑'), ' ' + t('paperWordBtn'))),
          h('a', { class: 'link small', style: 'display:inline-block;margin-top:8px', href: SCHOOL_URL, target: '_blank', rel: 'noopener' }, t('schoolPageLink'))));
      }
      // tours just for kids are listed in the kids mode only (a shared link still opens them)
      const only = app.tours.filter((x) => x.only === 'kids');
      if (!kidsOn() && only.length && !school()) body.append(h('div', { class: 'sec muted small', text: '🧒 ' + t('kidsOnlyHint', { n: only.length }) }));
      for (const tour of app.tours) {
        if (school() && !isSchoolTour(tour)) continue;
        if (tour.only === 'kids' && !kidsOn()) continue;
        if (kidsOn() && !tour.kids) continue; // a tour without a kids version is left out of the kids mode
        const kids = kidsActive(tour);
        const tx = kids ? pick(tour.kids) : pick(tour);
        const km = walkKm(tour);
        const n = tour.stops.length;
        // the stops themselves; a click starts the tour right there
        const stops = h('ol', { class: 'stops' }, ...tour.stops.map((stop, i) => {
          const lm = app.lmByName.get(stop.lm);
          return h('li', {}, h('button', { class: 'link', on: { click: () => app.startTour(tour, i, { push: true }) }, text: lm ? lmName(lm) : stop.lm }));
        }));
        body.append(h('div', { class: 'sec' },
          tour.only === 'kids' ? h('div', { class: 'tag', text: '🧒 ' + t('kidsOnlyTag') }) : null,
          kids && hasLevels(tour) ? h('div', { class: 'tag', text: LEVELS.map((L) => L.icon).join('') + ' ' + t('levelsTag') }) : null,
          h('h3', { style: 'font-size:14px', text: tx.title }),
          h('p', { style: 'margin:0 0 8px', text: tx.intro }),
          stops,
          h('div', { class: 'actions' },
            h('button', { class: 'btn primary', 'aria-label': t('tourStart') + ': ' + tx.title, on: { click: () => app.startTour(tour, null, { push: true }) } }, ico('▶'), ' ' + t('tourStart')),
            h('span', { class: 'muted', style: 'align-self:center', text: km ? t('tourWalk', { n, d: km }) : t('tourStops', { n }) })),
          kids ? h('div', { class: 'actions', style: 'margin-top:8px' },
            h('button', { class: 'btn', 'aria-label': t('badges') + ': ' + tx.title, on: { click: () => app.sheet.show(badgeBookView(app, tour)) } }, ico('🏅'), ' ' + t('badges')),
            h('span', { class: 'muted', style: 'align-self:center', text: t('badgeCount', { n: badgeCount(tour), m: badgeTotal(tour) }) + (allBadges(tour) ? ' 📜' : '') + (smartTour(tour) ? ' ⭐' : '') })) : null));
      }
    },
  };
}

export class TourPlayer {
  constructor(app) {
    this.app = app;
    this.tour = null;
    this.i = 0;
    this.auto = false;
    this.speaking = false;
    this.timer = 0;
    this.audio = new Audio();
    this.audio.preload = 'none';
    this.audioFor = null; // file of the loaded recording, to resume after pause
    this.onSite = true; // walking the tour: read a stop aloud when you arrive
    this.arrived = -1;
    this.unlocked = false; // the browser lets this.audio play without a tap
    this.wake = null; // screen wake lock while walking a tour
    if (typeof window !== 'undefined') {
      // any tap or key while a tour is open unlocks the audio for the arrival later on
      const unlock = () => this.unlock();
      for (const ev of ['touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.keepAwake(); });
    }
  }

  /**
   * Inside a tap: start the (silent) audio element once, so that iOS and Safari let it play a stop
   * by itself when you arrive there. Same for the device voice where a stop has no recording.
   */
  unlock() {
    if (this.unlocked || !this.tour || this.speaking || this.audioFor) return;
    this.unlocked = true;
    const a = this.audio;
    a.onended = null; // the silence must not count as the end of a stop
    a.src = silentWav();
    const p = a.play();
    // a pause right after (the next stop starting) is fine: calling play() inside the tap is what counts
    if (p) p.then(() => { if (!this.audioFor) a.pause(); }).catch((e) => { if (e && e.name === 'NotAllowedError') this.unlocked = false; });
    if (speech && !speech.speaking) {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speech.speak(u);
    }
  }

  /** walking a tour with your location on: keep the screen on, or the phone stops the location (and the tour) */
  keepAwake() {
    const want = !!(this.tour && this.onSite && this.app.loc && this.app.loc.state !== 'off');
    if (want && !this.wake && navigator.wakeLock && document.visibilityState === 'visible') {
      this.wake = 'pending';
      navigator.wakeLock.request('screen').then((l) => {
        this.wake = l;
        l.addEventListener('release', () => { if (this.wake === l) this.wake = null; });
        if (!(this.tour && this.onSite)) this.keepAwake();
      }).catch(() => { this.wake = null; });
    } else if (!want && this.wake && this.wake !== 'pending') {
      const l = this.wake;
      this.wake = null;
      l.release().catch(() => {});
    }
  }

  view(tour) {
    const self = this;
    return {
      key: 'tour',
      title: () => (kidsActive(tour) ? pick(tour.kids) : pick(tour)).title,
      share: () => ({ kind: 'tour', id: 'tour-' + tour.id, name: pick(tour).title }),
      render(body) { self.render(body); },
      foot(el) { self.renderFoot(el); },
      // the tour keeps running while you look at other places; the panel leads back to the stop
      keep: true,
      resume: () => t('backToTour', { i: self.i + 1 }),
      onResume() { self.frameStop(); },
      onClose() { self.stop(); },
    };
  }

  /** i: the stop to open; null for the start (a group in a class run carries on where it stopped) */
  start(tour, i = null, opts = {}) {
    if (i == null) i = isSchoolTour(tour) ? resumeStop(tour) : 0;
    this.stopSpeech();
    const prev = this.tour;
    this.tour = null;
    // showing the view may close an earlier tour (onClose → stop), so set the new one afterwards
    const v = this.view(tour);
    this.app.sheet.show(v, { root: !opts.push });
    this.tour = tour;
    this.finished = false;
    // a tour can show the town in another era (the town wall walk: around 1700); back to the year before when it ends
    if (tour.year && this.app.setYear && this.app.year !== tour.year) {
      if (this.yearBefore == null) this.yearBefore = this.app.year;
      this.app.setYear(tour.year);
    } else if (!tour.year && this.yearBefore != null) {
      if (prev && prev.year && this.app.year === prev.year) this.app.setYear(this.yearBefore);
      this.yearBefore = null;
    }
    // a tour without its own era shows today's town: when the map is in an era where one of its buildings
    // does not stand yet (the Globe, 2023), it comes back to today
    if (!tour.year && this.app.setYear && this.app.year !== TODAY && tour.stops.some((s) => { const lm = this.app.lmByName.get(s.lm); return lm && !existsIn(lm, this.app.year); })) this.app.setYear(TODAY);
    if (!opts.resume) track('Tour gestartet', { tour: tour.id, kinder: kidsActive(tour) ? 'ja' : 'nein' }); // not again after a reload
    this.arrived = -1;
    this.unlock(); // usually inside the tap on "Start"
    this.go(i);
    this.keepAwake();
    // already standing at a stop: the chosen one is read right away (still inside the tap), another
    // one only counts as reached, so the tour does not jump away from the stop you picked
    const here = this.stopHere();
    if (here >= 0) {
      this.arrived = here;
      if (here === this.i && this.onSite && !this.speaking && this.canSpeak(this.tour.stops[here])) this.speak();
    }
  }

  go(i) {
    const tour = this.tour;
    if (!tour) return;
    clearTimeout(this.timer);
    this.stopSpeech();
    this.i = Math.max(0, Math.min(tour.stops.length - 1, i));
    const stop = tour.stops[this.i];
    const lm = this.app.lmByName.get(stop.lm);
    this.frameStop();
    if (this.app.showRoute) this.app.showRoute(tour, this.i);
    if (this.i === lastStop(tour) && !this.finished) {
      this.finished = true; // last stop reached: counted once per tour run
      track('Tour beendet', { tour: tour.id, kinder: kidsActive(tour) ? 'ja' : 'nein' });
    }
    // keyboard and screen reader: focus stays on "Weiter", the new stop is read out
    const inSheet = this.app.sheet.el.contains(document.activeElement) && document.activeElement !== this.app.sheet.titleEl;
    this.app.sheet.render(true);
    if (inSheet) this.app.sheet.announce(t('stopOf', { i: this.i + 1, n: tour.stops.length }) + ': ' + (lm ? lmName(lm) : stop.lm));
    if (this.auto) this.speakOrWait();
  }

  /** camera to the current stop and mark it (also when coming back from a look at another place) */
  frameStop() {
    const stop = this.tour && this.tour.stops[this.i];
    const lm = stop && this.app.lmByName.get(stop.lm);
    if (!lm) return;
    // walking with the drone view: stay with the visitor, the line on the map shows the way
    const walking = this.app.loc && this.app.loc.state === 'follow';
    if (!walking) this.app.flyTo(lm, stop.d || 320, { pitch: 0.72, orbit: true });
    this.app.select(lm);
  }

  /**
   * phones: while a stop is read aloud the panel folds down and the camera moves in on the building;
   * at the end the panel opens again, with the riddle of the kids version in view
   */
  focusOn(on) {
    const sheet = this.app.sheet;
    if (!sheet.bottom || !this.tour) return;
    if (!on) { sheet.setMini(false); return; }
    sheet.setMini(true);
    const stop = this.tour.stops[this.i];
    const lm = this.app.lmByName.get(stop.lm);
    const walking = this.app.loc && this.app.loc.state === 'follow';
    if (lm && !walking) this.app.flyTo(lm, (stop.d || 320) * 0.7, { pitch: 0.72, orbit: true });
  }

  /** the reading has ended by itself: open the panel and show the riddle */
  readDone() {
    if (!this.app.sheet.mini) return;
    this.focusOn(false);
    const card = this.app.sheet.body.querySelector('.riddle');
    if (card) this.app.sheet.reveal(card);
  }

  render(body) {
    const tour = this.tour;
    if (!tour) return;
    const stop = tour.stops[this.i];
    const lm = this.app.lmByName.get(stop.lm);
    const n = tour.stops.length;
    const last = this.i === lastStop(tour);
    const kids = kidsActive(tour) && stop.kids;
    const cls = isSchoolTour(tour);
    body.append(h('div', { class: 'sec' + (kids ? ' kids' : '') },
      cls ? schoolLine() : null,
      h('div', { class: 'tourhead' },
        h('h3', { style: 'margin:0;font-size:15px;color:var(--ink)', text: lm ? lmName(lm) : stop.lm }),
        h('span', { class: 'muted small', text: t('stopOf', { i: this.i + 1, n }) })),
      h('div', { class: 'progress' }, h('div', { style: `width:${(stepOf(tour, this.i) / n) * 100}%` })),
      lm ? this.distance(lm) : null,
      kids ? h('div', { class: 'narrator small' }, ico('🔭'), ' ' + t('kidsNarrator')) : null,
      h('div', { class: 'prose' }, h('p', { text: this.text(stop) })),
      last && !kids ? h('p', { class: 'muted', style: 'margin:10px 0 0', text: t('tourDone') }) : null));
    const loc = this.app.loc;
    const opts = h('div', { class: 'actions', style: 'align-items:center' },
      loc && loc.hasFix && this.canSpeak(stop) ? h('label', { class: 'check', style: 'display:flex;gap:6px;align-items:center;cursor:pointer' },
        h('input', { type: 'checkbox', checked: this.onSite, on: { change: (e) => { this.onSite = e.target.checked; this.unlock(); this.keepAwake(); } } }),
        t('onSite')) : null,
      // kids mode: each stop is read aloud as soon as it opens, but the tour waits for the riddle (advance() stops there)
      this.canSpeak(stop) || !kids ? h('label', { class: 'check', style: 'display:flex;gap:6px;align-items:center;cursor:pointer' },
        h('input', { type: 'checkbox', checked: this.auto, on: { change: (e) => { this.auto = e.target.checked; if (this.auto && !this.speaking) this.speakOrWait(); if (!this.auto) clearTimeout(this.timer); } } }),
        t(kids ? 'autoRead' : 'autoplay')) : null,
      lm ? h('button', { class: 'btn', style: 'margin-left:auto', on: { click: () => this.app.showLandmark(lm, { push: true, keepCamera: true }) }, text: t('moreAbout') }) : null);
    if (kids) body.append(...riddleCard(this.app, tour, this.i, () => this.app.sheet.render()));
    // a group of a class run: once all is solved, the result for the teacher (and at the group's last stop the state so far)
    if (cls && school() && (last || classResult(tour).done)) body.append(resultCard(this.app, tour));
    body.append(h('div', { class: 'sec' }, opts));
    if (this.recording(stop)) body.append(h('div', { class: 'sec small muted', text: t('voiceCredit') }));
  }

  /** back / read aloud / next: below the text, always in view */
  renderFoot(el) {
    const tour = this.tour;
    if (!tour) return;
    const stop = tour.stops[this.i];
    // the order of the stops: a group in a class run may start at another one and go round (school.js)
    const prev = prevStop(tour, this.i), next = nextStop(tour, this.i);
    const last = next < 0;
    el.append(h('div', { class: 'tournav' },
      h('button', { class: 'btn', 'data-fk': 'prev', disabled: prev < 0, on: { click: () => this.go(prev) } }, ico('‹'), ' ' + t('prev')),
      this.canSpeak(stop)
        ? h('button', { class: 'btn', 'data-fk': 'speak', on: { click: () => this.toggleSpeech() } }, ...(this.speaking ? [ico('❚❚'), ' ' + t('pause')] : [ico('🔊'), ' ' + t('listen') + this.durLabel(stop)]))
        : h('span'),
      last
        ? h('button', { class: 'btn primary', 'data-fk': 'next', on: { click: () => this.app.sheet.close() } }, t('finish'))
        : h('button', { class: 'btn primary', 'data-fk': 'next', on: { click: () => this.go(next) } }, t('next') + ' ', ico('›'))));
  }

  /** distance and direction from your position to the stop */
  distance(lm) {
    const loc = this.app.loc;
    if (!loc || !loc.hasFix) return null;
    if (stopDistance(loc, lm) < ARRIVE_M) return h('div', { class: 'dist' }, ico('📍'), ' ' + t('youAreHere'));
    const d = loc.distanceTo(lm.x, lm.z);
    const b = loc.bearingTo(lm.x, lm.z);
    const rel = b - this.app.viewHeading();
    const txt = d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`;
    return h('div', { class: 'dist' },
      h('span', { class: 'arrow', 'aria-hidden': 'true', style: `transform: rotate(${Math.round(rel)}deg)`, text: '↑' }),
      t('distTo', { d: txt, dir: t('dirs')[Math.round(b / 45) % 8] }));
  }

  /**
   * The stop you are standing at, or -1: the nearest one within ARRIVE_M of its edge. Where two
   * overlap, the one you reached first stays until you have clearly moved on (10 m closer to the other).
   */
  stopHere() {
    const loc = this.app.loc;
    if (!this.tour || !loc || !loc.hasFix) return -1;
    let best = -1, bestD = ARRIVE_M, keepD = Infinity;
    this.tour.stops.forEach((s, k) => {
      const lm = this.app.lmByName.get(s.lm);
      if (!lm) return;
      const d = stopDistance(loc, lm);
      if (k === this.arrived) keepD = d;
      if (d < bestD) { bestD = d; best = k; }
    });
    if (keepD < ARRIVE_M && keepD < bestD + 10) return this.arrived;
    return best;
  }

  /** called on every position update: arriving at a stop opens it (and reads it aloud) */
  onLocation() {
    this.keepAwake();
    const loc = this.app.loc;
    if (!this.tour || !loc || !loc.hasFix) return;
    const best = this.stopHere();
    if (best < 0) { this.arrived = -1; return; }
    if (best === this.arrived) return;
    this.arrived = best;
    if (best !== this.i) this.go(best);
    const stop = this.tour.stops[best];
    if (!this.onSite || !this.canSpeak(stop)) return;
    const lm = this.app.lmByName.get(stop.lm);
    const name = lm ? lmName(lm) : stop.lm;
    if (this.speaking) return;
    this.speak((ok) => {
      // the browser refused to start without a tap: say where you are and what to tap
      if (this.app.toast) this.app.toast(ok ? 'nearStop' : 'nearStopTap', { name });
    });
  }

  /** the story for a stop: the kids version when the kids mode is on */
  text(stop) { return kidsActive(this.tour) && stop.kids ? pick(stop.kids).text : pick(stop); }
  // kids mode plays Hannes' recording (story + riddle of the level, see kidsRecording), otherwise the grown-up one;
  // null → device voice
  recording(stop) {
    if (kidsActive(this.tour) && stop.kids) return kidsRecording(this.tour, stop);
    return (stop.audio && stop.audio[lang]) || null;
  }
  canSpeak(stop) { return !!(this.recording(stop) || speech); }
  durLabel(stop) {
    const r = this.recording(stop);
    if (!r) return '';
    const s = Math.round(r.d);
    return ` ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  speakOrWait() {
    clearTimeout(this.timer);
    if (this.canSpeak(this.tour.stops[this.i])) this.speak();
    else this.timer = setTimeout(() => this.advance(), Math.max(9000, this.text(this.tour.stops[this.i]).length * 70));
  }

  advance() {
    if (!this.tour || !this.auto || kidsActive(this.tour)) return; // kids solve the riddle first
    if (this.i < this.tour.stops.length - 1) this.go(this.i + 1);
  }

  /** read the current stop; started(ok) tells whether the browser let it play */
  speak(started) {
    if (!this.tour) return;
    if (this.app.lmVoice) this.app.lmVoice.stop(); // one voice at a time
    const stop = this.tour.stops[this.i];
    const rec = this.recording(stop);
    if (rec) {
      // recorded narration (HeyGen); resume where it was paused. A kids stop at riddle level 1 or 3 is two
      // files: the story, then the question of the level (rec.next)
      const parts = rec.next ? [rec, rec.next] : [rec];
      const ids = parts.map((p) => p.f);
      const idx = this.i;
      if (!ids.includes(this.audioFor)) {
        this.audio.src = AUDIO_BASE + rec.f;
        this.audioFor = rec.f;
      }
      this.audio.onended = () => {
        if (this.i !== idx) return;
        const k = ids.indexOf(this.audioFor);
        if (k >= 0 && k < parts.length - 1) {
          this.audioFor = parts[k + 1].f;
          this.audio.src = AUDIO_BASE + parts[k + 1].f;
          this.audio.play().catch(() => { this.speaking = false; this.audioFor = null; this.focusOn(false); this.app.sheet.render(); });
          return;
        }
        this.speaking = false;
        this.audioFor = null;
        this.app.sheet.render();
        this.readDone();
        if (this.auto) this.timer = setTimeout(() => this.advance(), 1800);
      };
      this.speaking = true;
      this.audio.play().then(() => { this.unlocked = true; if (started) started(true); }).catch((e) => {
        if (ids.includes(this.audioFor) && e && e.name === 'NotAllowedError') this.audioFor = null;
        if (this.i !== idx) return;
        this.speaking = false; this.focusOn(false); this.app.sheet.render();
        if (started) started(false);
      });
      this.app.sheet.render();
      this.focusOn(true);
      return;
    }
    if (!speech) return;
    speech.cancel();
    const lm = this.app.lmByName.get(stop.lm);
    const u = new SpeechSynthesisUtterance(spoken(`${lm ? lmName(lm).replace(/[()]/g, ',') : stop.lm}. ${kidsActive(this.tour) && stop.kids ? kidsSpeech(this.tour, stop) : pick(stop)}`, lang));
    u.lang = lang === 'en' ? 'en-GB' : 'de-DE';
    const v = voiceFor(lang);
    if (v) u.voice = v;
    u.rate = 0.98;
    const idx = this.i;
    u.onend = () => {
      if (this.i !== idx || !this.speaking) return;
      this.speaking = false;
      this.app.sheet.render();
      this.readDone();
      if (this.auto) this.timer = setTimeout(() => this.advance(), 1800);
    };
    u.onerror = u.onend;
    this.speaking = true;
    speech.speak(u);
    this.app.sheet.render();
    this.focusOn(true);
    if (started) started(true);
  }

  toggleSpeech() {
    if (this.speaking) {
      this.pauseSpeech();
      this.focusOn(false);
      this.app.sheet.render();
    } else {
      const k = this.tour.id + '/' + this.i;
      if (this.voiceCounted !== k) { this.voiceCounted = k; track('Vorlesen', { was: 'Tour', tour: this.tour.id, station: String(this.i + 1) }); } // not again on resume
      this.speak();
    }
  }

  /** pause keeps the position of a recording (also used when a landmark card is read aloud) */
  pauseSpeech() {
    if (!this.speaking) return;
    clearTimeout(this.timer);
    this.speaking = false;
    this.audio.pause();
    if (speech) speech.cancel();
  }

  stopSpeech() {
    this.focusOn(false);
    this.speaking = false;
    this.audio.pause();
    this.audioFor = null;
    if (speech) speech.cancel();
  }

  stop() {
    clearTimeout(this.timer);
    this.stopSpeech();
    if (this.yearBefore != null && this.tour && this.tour.year && this.app.year === this.tour.year) this.app.setYear(this.yearBefore);
    this.yearBefore = null;
    this.tour = null;
    this.auto = false;
    this.arrived = -1;
    this.keepAwake();
    if (this.app.showRoute) this.app.showRoute(null);
    this.app.select(null);
    this.app.orbit(false);
  }
}
