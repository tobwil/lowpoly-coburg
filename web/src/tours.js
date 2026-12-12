// Guided tours: the camera flies from stop to stop; texts can be read aloud with the browser's speech synthesis.
import { t, pick, lang } from './i18n.js';
import { h, ico } from './sheet.js';
import { lmName } from './places.js';
import { track } from './analytics.js';
import { kidsOn, setKidsOn, kidsActive, kidsSpeech, riddleCard, badgeBookView, badgeCount, badgeTotal } from './kids.js';

const AUDIO_BASE = import.meta.env.BASE_URL;
const speech = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
// Spoken spelling for the browser voice (fallback without a recording), as PRONOUNCE in pipeline/tts.py:
// Veste like "Feste", St. Moriz like "Moritz", HUK like "hook" (not spelled out), Theatre in English, Torturm as Tor-Turm, Callenberg with K, Turner (gymnasts) in German.
const spoken = (text, lang) => {
  text = text.replace(/\bVeste\b/g, 'Feste').replace(/\bMoriz\b/g, 'Moritz');
  return lang === 'en' ? text.replace(/\bHUK\b/g, 'Hook') : text.replace(/\bHUK\b/g, 'Huhk').replace(/\bTheatre\b/g, 'Thiäter').replace(/\bTorturm\b/g, 'Tor-Turm').replace(/\bCallenberg/g, 'Kallenberg').replace(/\bTurner\b/g, 'Turrner');
};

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

export function toursListView(app) {
  return {
    key: 'tours',
    title: () => t('tours'),
    render(body) {
      body.append(h('div', { class: 'sec muted small', text: t('toursIntro') }));
      if (app.tours.some((x) => x.kids)) {
        body.append(h('div', { class: 'sec kidsswitch' },
          h('label', { class: 'check', style: 'display:flex;gap:8px;align-items:center;cursor:pointer;font-weight:bold' },
            h('input', { type: 'checkbox', checked: kidsOn(), on: { change: (e) => { setKidsOn(e.target.checked); track('Kindermodus', { an: e.target.checked ? 'ja' : 'nein' }); app.sheet.render(); } } }),
            ico('🧒'), ' ' + t('kidsMode')),
          h('div', { class: 'muted small', style: 'margin-top:2px', text: t('kidsModeHint') })));
      }
      for (const tour of app.tours) {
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
          h('h3', { style: 'font-size:14px', text: tx.title }),
          h('p', { style: 'margin:0 0 8px', text: tx.intro }),
          stops,
          h('div', { class: 'actions' },
            h('button', { class: 'btn primary', 'aria-label': t('tourStart') + ': ' + tx.title, on: { click: () => app.startTour(tour, 0, { push: true }) } }, ico('▶'), ' ' + t('tourStart')),
            h('span', { class: 'muted', style: 'align-self:center', text: km ? t('tourWalk', { n, d: km }) : t('tourStops', { n }) })),
          kids ? h('div', { class: 'actions', style: 'margin-top:8px' },
            h('button', { class: 'btn', 'aria-label': t('badges') + ': ' + tx.title, on: { click: () => app.sheet.show(badgeBookView(app, tour)) } }, ico('🏅'), ' ' + t('badges')),
            h('span', { class: 'muted', style: 'align-self:center', text: t('badgeCount', { n: badgeCount(tour), m: badgeTotal(tour) }) })) : null));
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

  start(tour, i = 0, opts = {}) {
    this.stopSpeech();
    this.tour = null;
    // showing the view may close an earlier tour (onClose → stop), so set the new one afterwards
    const v = this.view(tour);
    this.app.sheet.show(v, { root: !opts.push });
    this.tour = tour;
    this.finished = false;
    if (!opts.resume) track('Tour gestartet', { tour: tour.id, kinder: kidsActive(tour) ? 'ja' : 'nein' }); // not again after a reload
    this.go(i);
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
    if (this.i === tour.stops.length - 1 && !this.finished) {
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
    const last = this.i === n - 1;
    const kids = kidsActive(tour) && stop.kids;
    body.append(h('div', { class: 'sec' + (kids ? ' kids' : '') },
      h('div', { class: 'tourhead' },
        h('h3', { style: 'margin:0;font-size:15px;color:var(--ink)', text: lm ? lmName(lm) : stop.lm }),
        h('span', { class: 'muted small', text: t('stopOf', { i: this.i + 1, n }) })),
      h('div', { class: 'progress' }, h('div', { style: `width:${((this.i + 1) / n) * 100}%` })),
      lm ? this.distance(lm) : null,
      kids ? h('div', { class: 'narrator small' }, ico('🔭'), ' ' + t('kidsNarrator')) : null,
      h('div', { class: 'prose' }, h('p', { text: this.text(stop) })),
      last && !kids ? h('p', { class: 'muted', style: 'margin:10px 0 0', text: t('tourDone') }) : null));
    const loc = this.app.loc;
    const opts = h('div', { class: 'actions', style: 'align-items:center' },
      loc && loc.hasFix && this.canSpeak(stop) ? h('label', { class: 'check', style: 'display:flex;gap:6px;align-items:center;cursor:pointer' },
        h('input', { type: 'checkbox', checked: this.onSite, on: { change: (e) => { this.onSite = e.target.checked; } } }),
        t('onSite')) : null,
      kids ? null : h('label', { class: 'check', style: 'display:flex;gap:6px;align-items:center;cursor:pointer' },
        h('input', { type: 'checkbox', checked: this.auto, on: { change: (e) => { this.auto = e.target.checked; if (this.auto && !this.speaking) this.speakOrWait(); if (!this.auto) clearTimeout(this.timer); } } }),
        t('autoplay')),
      lm ? h('button', { class: 'btn', style: 'margin-left:auto', on: { click: () => this.app.showLandmark(lm, { push: true, keepCamera: true }) }, text: t('moreAbout') }) : null);
    if (kids) body.append(riddleCard(this.app, tour, this.i, () => this.app.sheet.render()));
    body.append(h('div', { class: 'sec' }, opts));
    if (this.recording(stop)) body.append(h('div', { class: 'sec small muted', text: t('voiceCredit') }));
  }

  /** back / read aloud / next: below the text, always in view */
  renderFoot(el) {
    const tour = this.tour;
    if (!tour) return;
    const stop = tour.stops[this.i];
    const last = this.i === tour.stops.length - 1;
    el.append(h('div', { class: 'tournav' },
      h('button', { class: 'btn', 'data-fk': 'prev', disabled: this.i === 0, on: { click: () => this.go(this.i - 1) } }, ico('‹'), ' ' + t('prev')),
      this.canSpeak(stop)
        ? h('button', { class: 'btn', 'data-fk': 'speak', on: { click: () => this.toggleSpeech() } }, ...(this.speaking ? [ico('❚❚'), ' ' + t('pause')] : [ico('🔊'), ' ' + t('listen') + this.durLabel(stop)]))
        : h('span'),
      last
        ? h('button', { class: 'btn primary', 'data-fk': 'next', on: { click: () => this.app.sheet.close() } }, t('finish'))
        : h('button', { class: 'btn primary', 'data-fk': 'next', on: { click: () => this.go(this.i + 1) } }, t('next') + ' ', ico('›'))));
  }

  /** distance and direction from your position to the stop */
  distance(lm) {
    const loc = this.app.loc;
    if (!loc || !loc.hasFix) return null;
    const d = loc.distanceTo(lm.x, lm.z);
    if (d < 35) return h('div', { class: 'dist' }, ico('📍'), ' ' + t('youAreHere'));
    const b = loc.bearingTo(lm.x, lm.z);
    const rel = b - this.app.viewHeading();
    const txt = d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`;
    return h('div', { class: 'dist' },
      h('span', { class: 'arrow', 'aria-hidden': 'true', style: `transform: rotate(${Math.round(rel)}deg)`, text: '↑' }),
      t('distTo', { d: txt, dir: t('dirs')[Math.round(b / 45) % 8] }));
  }

  /** called on every position update: arriving at a stop opens it (and reads it aloud) */
  onLocation() {
    const loc = this.app.loc;
    if (!this.tour || !loc || !loc.hasFix) return;
    let best = -1, bestD = 35;
    this.tour.stops.forEach((s, k) => {
      const lm = this.app.lmByName.get(s.lm);
      if (!lm) return;
      const d = loc.distanceTo(lm.x, lm.z);
      if (d < bestD) { bestD = d; best = k; }
    });
    if (best < 0) { this.arrived = -1; return; }
    if (best === this.arrived) return;
    this.arrived = best;
    if (best !== this.i) this.go(best);
    if (this.onSite && this.canSpeak(this.tour.stops[best]) && !this.speaking) this.speak();
  }

  /** the story for a stop: the kids version when the kids mode is on */
  text(stop) { return kidsActive(this.tour) && stop.kids ? pick(stop.kids).text : pick(stop); }
  // kids mode plays Hannes' recording (story + riddle), otherwise the grown-up one; null → device voice
  recording(stop) {
    const src = kidsActive(this.tour) && stop.kids ? stop.kids : stop;
    return (src.audio && src.audio[lang]) || null;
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

  speak() {
    if (!this.tour) return;
    if (this.app.lmVoice) this.app.lmVoice.stop(); // one voice at a time
    const stop = this.tour.stops[this.i];
    const rec = this.recording(stop);
    if (rec) {
      // recorded narration (HeyGen); resume where it was paused
      const id = rec.f;
      const idx = this.i;
      if (this.audioFor !== id) {
        this.audio.src = AUDIO_BASE + rec.f;
        this.audioFor = id;
      }
      this.audio.onended = () => {
        if (this.i !== idx) return;
        this.speaking = false;
        this.audioFor = null;
        this.app.sheet.render();
        this.readDone();
        if (this.auto) this.timer = setTimeout(() => this.advance(), 1800);
      };
      this.speaking = true;
      this.audio.play().catch(() => { this.speaking = false; this.focusOn(false); this.app.sheet.render(); });
      this.app.sheet.render();
      this.focusOn(true);
      return;
    }
    if (!speech) return;
    speech.cancel();
    const lm = this.app.lmByName.get(stop.lm);
    const u = new SpeechSynthesisUtterance(spoken(`${lm ? lmName(lm).replace(/[()]/g, ',') : stop.lm}. ${kidsActive(this.tour) && stop.kids ? kidsSpeech(stop) : pick(stop)}`, lang));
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
    this.tour = null;
    this.auto = false;
    if (this.app.showRoute) this.app.showRoute(null);
    this.app.select(null);
    this.app.orbit(false);
  }
}
