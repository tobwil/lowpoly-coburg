// Short hints on first use, at the top of the map: how to move the map (first start) and what the symbols
// on the map mean (the first time they show). Each is shown once per device and closes with "Got it".
import { t } from './i18n.js';
import { h } from './sheet.js';
import { ICON, poiColor } from './places.js';

const seen = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return true; } };
const remember = (k) => { try { localStorage.setItem(k, '1'); } catch { /* storage unavailable */ } };
const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)') : { matches: false };

// small pictures of the gestures (a hand would be too fine at this size: fingers as dots, arrows for the motion)
const svg = (d) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = d;
  return el;
};
const G = {
  pan: '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M10 4l2-2 2 2M10 20l2 2 2-2M4 10l-2 2 2 2M20 10l2 2-2 2"/>',
  pinch: '<circle cx="8" cy="16" r="2.6" fill="currentColor"/><circle cx="16" cy="8" r="2.6" fill="currentColor"/><path d="M4 20l-2 2M20 4l2-2M2 18v4h4M22 6V2h-4"/>',
  turn: '<circle cx="7" cy="12" r="2.6" fill="currentColor"/><circle cx="17" cy="12" r="2.6" fill="currentColor"/><path d="M5 5a9 9 0 0 1 14 0M19 19a9 9 0 0 1-14 0M17 3l2 2-2.5 1M7 21l-2-2 2.5-1"/>',
  tilt: '<circle cx="8" cy="13" r="2.6" fill="currentColor"/><circle cx="16" cy="13" r="2.6" fill="currentColor"/><path d="M12 2v6M10 4l2-2 2 2M12 22v-4M10 20l2 2 2-2"/>',
  tap: '<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="10.5" opacity=".5"/>',
  sign: '<rect x="3" y="4" width="18" height="8"/><path d="M12 12v8M6 8h12"/>',
  mouse: '<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 2.5v7M6 9.5h12"/>',
};

export class Hints {
  constructor(app) {
    this.app = app;
    this.el = document.getElementById('hint');
    this.body = document.getElementById('hintBody');
    this.title = document.getElementById('hintTitle');
    this.key = null;
    document.getElementById('hintOk').addEventListener('click', () => this.close());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.key && !app.sheet.open) this.close(); });
  }

  get open() { return !!this.key; }

  show(key, title, rows, foot) {
    this.key = key;
    this.title.textContent = title;
    this.body.replaceChildren(h('ul', { class: 'hintrows' }, rows.map(([icon, text]) => h('li', null, icon, h('span', { text })))));
    if (foot) this.body.append(h('p', { class: 'muted small', text: foot }));
    this.el.hidden = false;
  }

  close() {
    if (!this.key) return;
    remember(this.key);
    this.key = null;
    this.el.hidden = true;
    this.next();
  }

  /** first start: how to move the map (fingers on phones and tablets, mouse elsewhere) */
  intro() {
    if (seen('coburg-intro')) return this.next();
    const touch = coarse.matches;
    const rows = touch
      ? [[svg(G.pan), t('gPan')], [svg(G.pinch), t('gPinch')], [svg(G.turn), t('gTurn')], [svg(G.tilt), t('gTilt')], [svg(G.tap), t('gDouble')], [svg(G.sign), t('gSign')]]
      : [[svg(G.mouse), t('mPan')], [svg(G.turn), t('mTurn')], [svg(G.pinch), t('mZoom')], [svg(G.sign), t('gSignMouse')]];
    this.show('coburg-intro', t('introTitle'), rows, touch ? null : t('introKeys'));
  }

  /** the first time symbols are on the map: what they stand for */
  legend() {
    if (this.key || seen('coburg-legend')) return;
    const cats = (this.app.poiCats.length ? this.app.poiCats : Object.keys(ICON)).filter((c) => this.app.activeCats.has(c));
    const rows = cats.map((c) => {
      const m = h('span', { class: 'hintpoi', 'aria-hidden': 'true', text: ICON[c] });
      m.style.color = m.style.borderColor = poiColor(c);
      return [m, t('one_' + c)];
    });
    this.show('coburg-legend', t('legendTitle'), rows, t('legendFoot'));
  }

  /** the language changed: show the open hint again in the new one */
  refresh() {
    const k = this.key;
    this.key = null;
    this.el.hidden = true;
    if (k === 'coburg-intro') this.intro();
    else if (k) this.legend();
  }

  next() {
    if (!this.key && this.app.activeCats.size && !this.app.sheet.open) this.legend();
  }
}
