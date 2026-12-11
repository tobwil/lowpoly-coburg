// One panel for everything that opens: side panel on wide screens, bottom sheet on small ones (see style.css).
// Views form a stack so that e.g. place list → place details → back works.
// A view: { key, title(): string, render(body), share?(): target, leave?(), onClose?() }
import { t } from './i18n.js';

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

  /** root: start a new stack (from the dock or the map); otherwise push on top of the current view */
  show(view, { root = false } = {}) {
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
