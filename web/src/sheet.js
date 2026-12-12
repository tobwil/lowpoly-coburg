// One panel for everything that opens: side panel on wide screens, bottom sheet on small ones (see style.css).
// Views form a stack so that e.g. place list → place details → back works.
// A view: { key, title(): string, render(body), foot?(el), share?(): target, leave?(), onClose?() }
// foot(el): buttons that must always stay in reach (tour: back / read aloud / next) go into a bar below the
// scrolling text instead of its end, so a long text or a riddle can never push them out of the panel.
// A view with keep: true (a running tour) stays in the stack while you look around: whatever opens from the
// map, the dock or the top bar goes on top of it, closing that brings you back, and a bar under the header
// (resume(): its label) leads back at any time. Only its own close, back or "end tour" ends it.
import { t } from './i18n.js';

// phones (bottom sheet): views marked "peek" open half high so the map stays in view; the grip, a drag on
// the header or scrolling the text pulls the sheet up. Phones in landscape get the side panel (style.css).
const BOTTOM = window.matchMedia('(max-width: 899px) and (min-height: 521px)');
const DRAG = 40; // px of drag that switch between half and full height
// what keyboard focus can land on inside the panel
const FOCUSABLE = 'button:not([disabled]), summary, a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const visible = (el) => !!(el && el.isConnected && el.getClientRects().length);

export class Sheet {
  constructor() {
    this.el = document.getElementById('sheet');
    this.titleEl = document.getElementById('sheetTitle');
    this.body = document.getElementById('sheetBody');
    this.backBtn = document.getElementById('sheetBack');
    this.shareBtn = document.getElementById('sheetShare');
    this.foot = document.getElementById('sheetFoot');
    this.resumeBtn = document.getElementById('sheetResume');
    this.resumeBtn.addEventListener('click', () => this.popTo(this.anchor));
    this.stack = [];
    this.shown = null;
    this.listeners = [];
    this.onShare = null;
    this.peek = false;
    this.peekListeners = [];
    this.grip = document.getElementById('sheetGrip');
    this.mini = false;
    this.grip.addEventListener('click', () => {
      if (this.dragged) return;
      if (this.mini) this.setMini(false); else this.setPeek(!this.peek);
    });
    // a tap on the header of a folded sheet opens it again
    this.el.querySelector('.shead').addEventListener('click', (e) => { if (this.mini && !e.target.closest('button')) this.setMini(false); });
    this.initDrag(this.grip);
    this.initDrag(this.el.querySelector('.shead'));
    this.body.addEventListener('scroll', () => { if (this.peek && this.body.scrollTop > 24) this.setPeek(false); }, { passive: true });
    BOTTOM.addEventListener('change', () => { if (!BOTTOM.matches) this.setPeek(false); });
    this.opener = null; // element that had focus before the panel opened; gets it back on close
    this.live = document.getElementById('sheetLive');
    document.getElementById('sheetClose').addEventListener('click', () => this.dismiss());
    this.backBtn.addEventListener('click', () => this.back());
    this.shareBtn.addEventListener('click', () => {
      const v = this.current;
      if (v && v.share && this.onShare) this.onShare(v.share());
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.stack.length) return;
      // Esc in a text field or an open select belongs to that field
      if ((e.target instanceof HTMLInputElement && e.target.type === 'text') || e.target instanceof HTMLSelectElement) return;
      if (this.stack.length > 1) this.back(); else this.close();
    });
  }

  get current() { return this.stack[this.stack.length - 1] || null; }
  get root() { return this.stack[0] || null; }
  /** index of the view that stays open while you look around (a running tour), -1 if none */
  get anchor() {
    for (let i = this.stack.length - 1; i >= 0; i--) if (this.stack[i].keep) return i;
    return -1;
  }
  /** what a dock button opened: the first view above the kept one, else the root */
  get section() {
    const a = this.anchor;
    return a >= 0 && a < this.stack.length - 1 ? this.stack[a + 1] : this.root;
  }
  get open() { return this.stack.length > 0; }

  onChange(fn) { this.listeners.push(fn); }

  /** fn() runs once the sheet has settled at its new height (half or full) */
  onPeek(fn) { this.peekListeners.push(fn); }

  /** phones only */
  get bottom() { return BOTTOM.matches; }

  /**
   * phones: fold the sheet down to its header and the button bar (a tour stop being read aloud, so the
   * building is in view); the grip, a tap on the header or a drag up opens it again
   */
  setMini(on) {
    on = !!on && BOTTOM.matches && this.open;
    if (on === this.mini) return;
    this.mini = on;
    this.el.classList.toggle('mini', on);
    this.grip.setAttribute('aria-expanded', String(!on && !this.peek));
    this.grip.setAttribute('aria-label', t(on || this.peek ? 'sheetMore' : 'sheetLess'));
    this.grip.title = this.grip.getAttribute('aria-label');
    for (const fn of this.listeners) fn(this);
  }

  setPeek(on) {
    on = !!on && BOTTOM.matches;
    this.el.style.maxHeight = '';
    if (on === this.peek) return;
    this.peek = on;
    this.el.classList.toggle('peek', on);
    this.grip.setAttribute('aria-expanded', String(!on));
    this.grip.setAttribute('aria-label', t(on ? 'sheetMore' : 'sheetLess'));
    this.grip.title = this.grip.getAttribute('aria-label');
    if (!on) this.body.scrollTop = Math.max(this.body.scrollTop, 0);
    clearTimeout(this.peekTimer);
    this.peekTimer = setTimeout(() => { for (const fn of this.peekListeners) fn(this); }, 300); // after the CSS transition
  }

  /** drag the sheet up (full height) or down (half height, then closed) by the grip or the header */
  initDrag(el) {
    let start = null;
    el.addEventListener('pointerdown', (e) => {
      if (!BOTTOM.matches || e.target.closest('button:not(#sheetGrip)')) return;
      start = { y: e.clientY, h: this.el.offsetHeight, id: e.pointerId };
      this.dragged = false;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dy = e.clientY - start.y;
      if (Math.abs(dy) > 6) this.dragged = true;
      if (this.dragged) {
        this.el.classList.add('dragging');
        this.el.style.maxHeight = Math.max(60, start.h - dy) + 'px';
      }
    });
    const end = (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dy = e.clientY - start.y;
      start = null;
      this.el.classList.remove('dragging');
      if (!this.dragged) return;
      if (dy < -DRAG) { this.setMini(false); this.setPeek(false); }
      else if (dy > DRAG && !this.peek) this.setPeek(true);
      else if (dy > DRAG * 2) { this.el.style.maxHeight = ''; this.dismiss(); }
      else this.el.style.maxHeight = '';
      setTimeout(() => { this.dragged = false; }, 0); // the click after a drag is not a tap
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  /** root: start a new stack (from the dock or the map); otherwise push on top of the current view */
  show(view, { root = false } = {}) {
    this.setMini(false);
    this.setPeek(view.peek);
    const active = document.activeElement;
    if (!this.open || !this.el.contains(active)) this.opener = active && active !== document.body ? active : null;
    // remember where focus was in the view below, for "back"
    if (this.current && this.current.key !== view.key && (!root || this.current.keep)) this.current.focusAt = this.focusSnapshot();
    if (root) {
      // a running tour stays below (unless a tour replaces it): the new view goes on top of it
      const a = view.keep ? -1 : this.anchor;
      for (const v of this.stack.slice(a + 1)) if (v !== view && v.onClose) v.onClose();
      this.stack = [...this.stack.slice(0, a + 1), view];
    } else {
      const cur = this.current;
      if (cur && cur.key === view.key) this.stack[this.stack.length - 1] = view;
      else this.stack.push(view);
    }
    this.render(true, 'title');
  }

  /** dock buttons: open the view, or close it when it is already the open root */
  toggle(view) {
    const s = this.section;
    if (s && s.key === view.key) this.dismiss();
    else this.show(view, { root: true });
  }

  back() {
    if (this.stack.length < 2) return this.close();
    this.popTo(this.stack.length - 2);
  }

  /** close the views above index i and show that one again */
  popTo(i) {
    if (i < 0 || i >= this.stack.length - 1) return;
    while (this.stack.length > i + 1) {
      const v = this.stack.pop();
      if (v.onClose) v.onClose();
    }
    const cur = this.current;
    // back at the full height of that view (a place looked at in between opens half high on phones)
    this.setPeek(cur.peek);
    this.render(true, cur.focusAt || 'title');
    if (cur.onResume) cur.onResume();
  }

  /** the panel's close button: back to a running tour when you were looking around, else close */
  dismiss() {
    const a = this.anchor;
    if (a >= 0 && a < this.stack.length - 1) this.popTo(a);
    else this.close();
  }

  close() {
    if (!this.stack.length) return;
    const hadFocus = this.el.contains(document.activeElement) || document.activeElement === document.body;
    if (this.shown && this.shown.leave) this.shown.leave();
    for (const v of this.stack) if (v.onClose) v.onClose();
    this.stack = [];
    this.shown = null;
    this.setMini(false);
    this.setPeek(false);
    this.el.classList.add('hidden');
    // keyboard users continue where they opened the panel (or on the map)
    if (hadFocus) {
      const back = visible(this.opener) ? this.opener : document.getElementById('view');
      if (back) back.focus({ preventScroll: true });
    }
    this.opener = null;
    this.emit();
  }

  /**
   * redraw the current view (language change, live data); keeps the scroll position and the focused control.
   * focus: 'title' moves focus to the panel heading (a new view), a snapshot puts it back on a control.
   */
  render(reset = false, focus = null) {
    const v = this.current;
    if (!v) return;
    const snap = focus || this.focusSnapshot();
    const keep = reset ? 0 : this.body.scrollTop;
    if (this.shown && this.shown.leave) this.shown.leave();
    this.shown = v;
    this.titleEl.textContent = v.title();
    this.backBtn.hidden = this.stack.length < 2;
    this.shareBtn.hidden = !v.share;
    this.body.replaceChildren();
    v.render(this.body);
    this.foot.replaceChildren();
    if (v.foot) v.foot(this.foot);
    this.foot.hidden = !this.foot.hasChildNodes();
    const a = this.anchor, kept = a >= 0 && a < this.stack.length - 1 ? this.stack[a] : null;
    this.resumeBtn.hidden = !kept;
    if (kept) this.resumeBtn.replaceChildren(ico('‹'), ' ' + (kept.resume ? kept.resume() : kept.title()));
    this.el.classList.remove('hidden');
    this.body.scrollTop = keep;
    this.backBtn.title = t('back');
    this.grip.title = t(this.peek ? 'sheetMore' : 'sheetLess');
    this.grip.setAttribute('aria-label', this.grip.title);
    this.restoreFocus(snap);
    this.emit();
  }

  /** which control has focus inside the panel, as something that survives a redraw */
  focusSnapshot() {
    const a = document.activeElement;
    if (!a || !this.el.contains(a)) return null;
    if (a === this.titleEl) return 'title';
    return { key: focusKey(a), idx: [...this.el.querySelectorAll(FOCUSABLE)].indexOf(a) };
  }

  restoreFocus(snap) {
    if (!snap) return;
    if (snap === 'title') { this.titleEl.focus({ preventScroll: true }); return; }
    if (this.el.contains(document.activeElement) && document.activeElement !== document.body && focusKey(document.activeElement) === snap.key) return;
    const all = [...this.el.querySelectorAll(FOCUSABLE)].filter(visible);
    // the same control, else whatever is now in its place (e.g. the next answer after a wrong one)
    const el = all.find((x) => focusKey(x) === snap.key) || all[Math.min(Math.max(snap.idx, 0), all.length - 1)] || this.titleEl;
    el.focus({ preventScroll: true });
    if (el !== this.titleEl && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }

  /**
   * scroll the panel so that el (from its top to the end of `until`, default el) is in view, e.g. the badge
   * that appears under a riddle; half-high sheets on phones open fully first. Smooth unless reduced motion.
   */
  reveal(el, until = el) {
    if (!el || !this.body.contains(el)) return;
    const grow = this.peek;
    if (grow) this.setPeek(false);
    const go = () => {
      const b = this.body.getBoundingClientRect(), r = el.getBoundingClientRect(), u = until.getBoundingClientRect();
      const pad = 12;
      let dy = 0;
      if (u.bottom + pad > b.bottom) dy = u.bottom + pad - b.bottom; // bring the end into view…
      if (r.top - dy - pad < b.top) dy = r.top - pad - b.top; // …but never push the start out at the top
      if (Math.abs(dy) < 2) return;
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.body.scrollBy({ top: dy, behavior: smooth ? 'smooth' : 'auto' });
    };
    // after the sheet has grown (phones) and the new content has its size
    if (grow) setTimeout(go, 320); else requestAnimationFrame(go);
  }

  /** read a short message to screen readers (riddle answers, tour stops) */
  announce(msg) {
    if (!this.live) return;
    this.live.textContent = '';
    setTimeout(() => { this.live.textContent = msg; }, 60);
  }

  emit() { for (const fn of this.listeners) fn(this); }
}

// ---------------------------------------------------------------- tiny DOM helpers shared by the views
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

/** identity of a control across redraws: data-fk, id, or its label */
function focusKey(el) {
  return el.dataset.fk || el.id || el.tagName + ':' + (el.getAttribute('aria-label') || el.textContent || '').trim();
}

/** a symbol or emoji shown next to a text, hidden from screen readers (they would read its name) */
export function ico(s) {
  return h('span', { 'aria-hidden': 'true', text: s });
}

export function paragraphs(text) {
  return String(text).split(/\n+/).filter((s) => s.trim()).map((s) => h('p', { text: s.trim() }));
}

export function extLink(href, label, cls = '') {
  // links come partly from OpenStreetMap: only web addresses become links (never javascript: or data:)
  if (!/^https?:\/\//i.test(String(href || ''))) return h('span', { class: cls, text: String(label).replace(/\s*↗$/, '') });
  // arrows such as "➜ Route" or "Website ↗" are decoration
  const m = String(label).match(/^([➜▶]\s)?(.*?)(\s↗)?$/s);
  return h('a', { href, target: '_blank', rel: 'noopener', class: cls }, m[1] ? ico(m[1]) : null, m[2], m[3] ? ico(m[3]) : null);
}
