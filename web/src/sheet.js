// One panel for everything that opens: side panel on wide screens, bottom sheet on small ones (see style.css).
// Views form a stack so that e.g. place list → place details → back works.
// A view: { key, title(): string, render(body), share?(): target, leave?(), onClose?() }
import { t } from './i18n.js';

// phones (bottom sheet): views marked "peek" open half high so the map stays in view; the grip, a drag on
// the header or scrolling the text pulls the sheet up. Phones in landscape get the side panel (style.css).
const BOTTOM = window.matchMedia('(max-width: 899px) and (min-height: 521px)');
const DRAG = 40; // px of drag that switch between half and full height

export class Sheet {
  constructor() {
    this.el = document.getElementById('sheet');
    this.titleEl = document.getElementById('sheetTitle');
    this.body = document.getElementById('sheetBody');
    this.backBtn = document.getElementById('sheetBack');
    this.shareBtn = document.getElementById('sheetShare');
    this.stack = [];
    this.shown = null;
    this.listeners = [];
    this.onShare = null;
    this.peek = false;
    this.peekListeners = [];
    this.grip = document.getElementById('sheetGrip');
    this.grip.addEventListener('click', () => { if (!this.dragged) this.setPeek(!this.peek); });
    this.initDrag(this.grip);
    this.initDrag(this.el.querySelector('.shead'));
    this.body.addEventListener('scroll', () => { if (this.peek && this.body.scrollTop > 24) this.setPeek(false); }, { passive: true });
    BOTTOM.addEventListener('change', () => { if (!BOTTOM.matches) this.setPeek(false); });
    document.getElementById('sheetClose').addEventListener('click', () => this.close());
    this.backBtn.addEventListener('click', () => this.back());
    this.shareBtn.addEventListener('click', () => {
      const v = this.current;
      if (v && v.share && this.onShare) this.onShare(v.share());
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.stack.length) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (this.stack.length > 1) this.back(); else this.close();
    });
  }

  get current() { return this.stack[this.stack.length - 1] || null; }
  get root() { return this.stack[0] || null; }
  get open() { return this.stack.length > 0; }

  onChange(fn) { this.listeners.push(fn); }

  /** fn() runs once the sheet has settled at its new height (half or full) */
  onPeek(fn) { this.peekListeners.push(fn); }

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
      if (dy < -DRAG) this.setPeek(false);
      else if (dy > DRAG && !this.peek) this.setPeek(true);
      else if (dy > DRAG * 2) { this.el.style.maxHeight = ''; this.close(); }
      else this.el.style.maxHeight = '';
      setTimeout(() => { this.dragged = false; }, 0); // the click after a drag is not a tap
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  /** root: start a new stack (from the dock or the map); otherwise push on top of the current view */
  show(view, { root = false } = {}) {
    this.setPeek(view.peek);
    if (root) {
      for (const v of this.stack) if (v !== view && v.onClose) v.onClose();
      this.stack = [view];
    } else {
      const cur = this.current;
      if (cur && cur.key === view.key) this.stack[this.stack.length - 1] = view;
      else this.stack.push(view);
    }
    this.render(true);
  }

  /** dock buttons: open the view, or close it when it is already the open root */
  toggle(view) {
    if (this.root && this.root.key === view.key) this.close();
    else this.show(view, { root: true });
  }

  back() {
    if (this.stack.length < 2) return this.close();
    const v = this.stack.pop();
    if (v.onClose) v.onClose();
    this.render(true);
  }

  close() {
    if (!this.stack.length) return;
    if (this.shown && this.shown.leave) this.shown.leave();
    for (const v of this.stack) if (v.onClose) v.onClose();
    this.stack = [];
    this.shown = null;
    this.setPeek(false);
    this.el.classList.add('hidden');
    this.emit();
  }

  /** redraw the current view (language change, live data); keeps the scroll position */
  render(reset = false) {
    const v = this.current;
    if (!v) return;
    const keep = reset ? 0 : this.body.scrollTop;
    if (this.shown && this.shown.leave) this.shown.leave();
    this.shown = v;
    this.titleEl.textContent = v.title();
    this.backBtn.hidden = this.stack.length < 2;
    this.shareBtn.hidden = !v.share;
    this.body.replaceChildren();
    v.render(this.body);
    this.el.classList.remove('hidden');
    this.body.scrollTop = keep;
    this.el.setAttribute('aria-label', v.title());
    this.backBtn.title = t('back');
    this.grip.title = t(this.peek ? 'sheetMore' : 'sheetLess');
    this.grip.setAttribute('aria-label', this.grip.title);
    this.emit();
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

export function paragraphs(text) {
  return String(text).split(/\n+/).filter((s) => s.trim()).map((s) => h('p', { text: s.trim() }));
}

export function extLink(href, label, cls = '') {
  return h('a', { href, target: '_blank', rel: 'noopener', class: cls, text: label });
}
