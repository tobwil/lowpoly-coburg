// One panel for everything that opens: side panel on wide screens, bottom sheet on small ones (see style.css).
// Views form a stack so that e.g. place list → place details → back works.
// A view: { key, title(): string, render(body), share?(): target, leave?(), onClose?() }
import { t } from './i18n.js';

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
    this.stack = [];
    this.shown = null;
    this.listeners = [];
    this.onShare = null;
    this.opener = null; // element that had focus before the panel opened; gets it back on close
    this.live = document.getElementById('sheetLive');
    document.getElementById('sheetClose').addEventListener('click', () => this.close());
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
  get open() { return this.stack.length > 0; }

  onChange(fn) { this.listeners.push(fn); }

  /** root: start a new stack (from the dock or the map); otherwise push on top of the current view */
  show(view, { root = false } = {}) {
    const active = document.activeElement;
    if (!this.open || !this.el.contains(active)) this.opener = active && active !== document.body ? active : null;
    // remember where focus was in the view below, for "back"
    if (!root && this.current && this.current.key !== view.key) this.current.focusAt = this.focusSnapshot();
    if (root) {
      for (const v of this.stack) if (v !== view && v.onClose) v.onClose();
      this.stack = [view];
    } else {
      const cur = this.current;
      if (cur && cur.key === view.key) this.stack[this.stack.length - 1] = view;
      else this.stack.push(view);
    }
    this.render(true, 'title');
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
    this.render(true, this.current.focusAt || 'title');
  }

  close() {
    if (!this.stack.length) return;
    const hadFocus = this.el.contains(document.activeElement) || document.activeElement === document.body;
    if (this.shown && this.shown.leave) this.shown.leave();
    for (const v of this.stack) if (v.onClose) v.onClose();
    this.stack = [];
    this.shown = null;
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
    this.el.classList.remove('hidden');
    this.body.scrollTop = keep;
    this.backBtn.title = t('back');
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
  // arrows such as "➜ Route" or "Website ↗" are decoration
  const m = String(label).match(/^([➜▶]\s)?(.*?)(\s↗)?$/s);
  return h('a', { href, target: '_blank', rel: 'noopener', class: cls }, m[1] ? ico(m[1]) : null, m[2], m[3] ? ico(m[3]) : null);
}
