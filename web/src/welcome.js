// Start page: shown once, before the map, to first-time visitors who come without a link to a place.
// It says what the map offers (explore, audio tours, kids' riddles) while the map loads behind it, so
// there is no extra wait. Returning visitors and shared links (#…, /s/… pages) go straight to the map;
// "Über" has a button to show it again.
import { t, lang, setLang, onLang } from './i18n.js';
import { h } from './sheet.js';

const SEEN = 'coburg-welcome';
const IMG = import.meta.env.BASE_URL + 'welcome/'; // the start picture, rendered from the map itself (Altstadt, Veste behind)
const seen = () => {
  try { return localStorage.getItem(SEEN) === '1' || localStorage.getItem('coburg-intro') === '1'; } catch { return false; }
};
const remember = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* storage unavailable */ } };

const svg = (d) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = d;
  return el;
};
const ICONS = {
  explore: '<path d="M3 21h18M5 21v-9l2-1.5L9 12v2h2V8.5l1-1.5 1 1.5V14h2v-2l2-1.5 2 1.5v9"/><path d="M10.5 21v-3.5h3V21M12 7V3l2.5 1L12 5"/>',
  audio: '<path d="M4 18v-5a8 8 0 0 1 16 0v5"/><path d="M4 15h3.5v6H4zM16.5 15H20v6h-3.5z"/>',
  kids: '<circle cx="12" cy="9" r="6"/><path d="M12 5.6l1.1 2.2 2.4.3-1.8 1.6.5 2.4L12 10.9l-2.2 1.2.5-2.4-1.8-1.6 2.4-.3z"/><path d="M8.5 14l-2 7 3-1.5 1.5 2.5 1-5.5M15.5 14l2 7-3-1.5-1.5 2.5-1-5.5"/>',
};

export class Welcome {
  /** onGo(what): the visitor chose 'map', 'tours' or 'kids' */
  constructor(onGo) {
    this.onGo = onGo;
    this.el = null;
    this.progress = 0;
    this.ready = false;
    this.isOpen = false;
    onLang(() => { if (this.isOpen) this.render(); });
  }

  /** first visit, no link to a place: show the start page */
  static wanted() {
    return !location.hash && !new URLSearchParams(location.search).has('map') && !seen();
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    if (!this.el) {
      this.el = h('section', { id: 'welcome', 'aria-labelledby': 'wTitle' });
      document.body.append(this.el);
    }
    this.render();
    // everything behind the page is out of reach for keyboard and screen readers while it is open
    for (const el of document.body.children) if (el !== this.el && el.id !== 'loading') el.inert = true;
    this.el.hidden = false;
    this.el.scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('show')));
    const title = this.el.querySelector('h1');
    if (title) title.focus({ preventScroll: true });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    remember();
    for (const el of document.body.children) el.inert = false;
    this.el.classList.remove('show');
    const el = this.el;
    setTimeout(() => { if (!this.isOpen) el.hidden = true; }, 380);
  }

  go(what) {
    this.close();
    this.onGo(what);
  }

  /** load progress of the map behind (0..1); ready once it can be shown */
  setProgress(f, ready = false) {
    this.progress = f;
    this.ready = this.ready || ready;
    const s = this.el && this.el.querySelector('#wState');
    if (s) s.textContent = this.stateText();
  }

  stateText() {
    return this.ready ? t('wReady') : t('wLoadingBg', { p: Math.round(this.progress * 100) + ' %' });
  }

  render() {
    const langFocused = !!(document.activeElement && document.activeElement.classList.contains('wlang'));
    const other = lang === 'de' ? 'en' : 'de';
    const tile = (key, icon, title, text, go, extra) => {
      const id = 'w-' + key;
      return h('li', null, h('button', { class: 'wtile ' + icon, 'aria-labelledby': id + 'T', 'aria-describedby': id + 'D', on: { click: () => this.go(key) } },
        h('span', { class: 'wico' }, svg(ICONS[icon])),
        h('span', { class: 'wtxt' },
          h('span', { class: 'wtt', id: id + 'T' }, title, extra || null),
          h('span', { class: 'wtd', id: id + 'D', text }),
          h('span', { class: 'wcta', 'aria-hidden': 'true' }, go, ' →'))));
    };
    this.el.replaceChildren(h('div', { class: 'wwrap' },
      h('header', { class: 'whead' },
        h('p', { class: 'wlogo' }, 'Mini-Coburg ', h('span', { text: '3D' })),
        h('button', { class: 'wlang', lang: other, 'aria-label': t('langLabel'), title: t('langLabel'), on: { click: () => setLang(other) }, text: t('langShort') })),
      h('div', { class: 'whero' },
        h('img', { src: IMG + 'hero-1600.webp', srcset: `${IMG}hero-800.webp 800w, ${IMG}hero-1200.webp 1200w, ${IMG}hero-1600.webp 1600w`, sizes: '(min-width: 1180px) 1100px, 100vw',
          width: '1600', height: '900', alt: t('wHeroAlt'), decoding: 'async', fetchpriority: 'high' })),
      h('div', { class: 'wintro' },
        h('h1', { id: 'wTitle', tabindex: '-1', text: t('wTitle') }),
        h('p', { class: 'wlead', text: t('wLead') })),
      h('h2', { class: 'sr-only', text: t('wFeatures') }),
      h('ul', { class: 'wtiles' },
        tile('map', 'explore', t('wExplore'), t('wExploreText'), t('wExploreGo')),
        tile('tours', 'audio', t('wAudio'), t('wAudioText'), t('wAudioGo')),
        tile('kids', 'kids', t('wKids'), t('wKidsText'), t('wKidsGo'), h('span', { class: 'wtag', 'aria-hidden': 'true', text: t('wKidsTag') }))),
      h('p', { class: 'wmore', text: t('wMore') }),
      h('div', { class: 'wgo' },
        h('button', { class: 'btn primary wopen', on: { click: () => this.go('map') } }, t('wOpen'), h('span', { 'aria-hidden': 'true', text: ' →' })),
        h('p', { class: 'wstate', id: 'wState', text: this.stateText() })),
      h('footer', { class: 'wfoot' },
        t('credit') + ': Bayer. Vermessungsverwaltung · OpenStreetMap · gtfs.de · ',
        h('a', { href: 'impressum.html', text: t('imprint') }), ' · ',
        h('a', { href: 'datenschutz.html', text: t('privacyPolicy') }))));
    if (langFocused) this.el.querySelector('.wlang').focus({ preventScroll: true }); // after switching the language
  }
}
