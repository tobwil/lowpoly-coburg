// Start page: shown once, before the map, to first-time visitors who come without a link to a place.
// A short story in five chapters (landmarks, time travel, audio tours, kids, day and night), after the teaser film, each with
// pictures rendered from the map itself, while the map loads behind it. Returning visitors and shared
// links (#…, /s/… pages) go straight to the map; the name in the title bar and "Über" open it again.
// It follows the phone's light or dark mode, with the town by day or at night.
import { t, lang, setLang, onLang } from './i18n.js';
import { h } from './sheet.js';
import { track } from './analytics.js';
import { LOGO_SVG, WORDMARK } from './logo.js';
import { teaserBlock } from './teaser.js';

const SEEN = 'coburg-welcome';
const BASE = import.meta.env.BASE_URL;
const IMG = BASE + 'welcome/'; // rendered from the map (web/public/welcome, see /startseite in the notes)
// the page follows the phone's light or dark mode: in dark mode it shows the town at night (*-nacht.webp)
const DARK = '(prefers-color-scheme: dark)';
const seen = () => {
  try { return localStorage.getItem(SEEN) === '1' || localStorage.getItem('coburg-intro') === '1'; } catch { return false; }
};
const remember = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* storage unavailable */ } };

// the landmark gallery: picture welcome/g-<id>.webp, tap → the map flies there
const GALLERY = [
  ['veste-coburg', 'Veste Coburg', 'Veste Coburg'],
  ['schloss-ehrenburg', 'Schloss Ehrenburg', 'Ehrenburg Palace'],
  ['marktplatz', 'Marktplatz', 'Market Square'],
  ['rathaus', 'Rathaus', 'Town Hall'],
  ['st-moriz', 'St. Moriz', 'St Moriz Church'],
  ['landestheater', 'Landestheater', 'Landestheater'],
  ['globe-coburg', 'Globe Coburg', 'Globe Coburg'],
  ['spitaltor', 'Spitaltor', 'Spitaltor Gate'],
  ['arkaden', 'Arkaden', 'Arcades'],
  ['schloss-callenberg', 'Schloss Callenberg', 'Callenberg Castle'],
];
const TOURS = [
  ['Altstadt-Rundgang', 'Old Town Walk', 11], ['Auf Luthers Spuren', "In Luther's Footsteps", 5],
  ['Die Herzöge', 'The Dukes', 9], ['Coburg und das britische Königshaus', 'Coburg and the British Royal Family', 8],
];
// the chips on the opening picture: icon, label, the chapter they scroll to
const FEATURES = [
  ['🎬', 'fFilm', 'wcFilm'], ['🏰', 'fLm', 'wc1'], ['⏳', 'fTime', 'wc2'],
  ['🎧', 'fTours', 'wc3'], ['🧩', 'fKids', 'wc4'], ['🌙', 'fNight', 'wc5'],
];
const BADGES = ['🌭', '🔭', '👑', '🛡️', '🗝️', '🏰', '🐎', '🔔', '⚔️', '🚂'];
// listening samples: the first stop of the old town walk, grown-up and Hannes' version
const SAMPLE = {
  tour: { de: 'audio/tours/altstadt-00-de-f5ab299ea0.mp3', en: 'audio/tours/altstadt-00-en-2865a51c8e.mp3' },
  kids: { de: 'audio/tours/altstadt-k00-de-3e5a22dc84.mp3', en: 'audio/tours/altstadt-k00-en-f52220e4d6.mp3' },
};

const svg = (d) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = d;
  return el;
};
const PLAY = '<path d="M8 5.5v13l10-6.5z" fill="currentColor"/>';
const PAUSE = '<path d="M8 5.5v13M16 5.5v13" stroke-width="3"/>';
const html = (s) => { const d = document.createElement('div'); d.innerHTML = s; return d.firstElementChild; };

export class Welcome {
  /** onGo(what): 'map', 'tours', 'kids', 'time', 'night' or 'lm:<id>' */
  constructor(onGo) {
    this.onGo = onGo;
    this.el = null;
    this.progress = 0;
    this.ready = false;
    this.isOpen = false;
    this.audio = null;
    this.playing = null;
    onLang(() => { if (this.isOpen) { this.stopAudio(); this.render(); } });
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
    this.barColor(true);
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('show')));
    const title = this.el.querySelector('h1');
    if (title) title.focus({ preventScroll: true });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.stopAudio();
    if (this.el) for (const v of this.el.querySelectorAll('video')) v.pause();
    remember();
    this.barColor(false);
    for (const el of document.body.children) el.inert = false;
    this.el.classList.remove('show');
    const el = this.el;
    setTimeout(() => { if (!this.isOpen) el.hidden = true; }, 380);
  }

  /** the phone's browser bar: dark over the page in dark mode, the map's paper colour again behind it */
  barColor(open) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    meta.dataset.map ||= meta.content;
    meta.content = open && matchMedia(DARK).matches ? '#161a23' : meta.dataset.map;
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

  // ---------------------------------------------------------------- listening samples
  stopAudio() {
    if (this.audio) this.audio.pause();
    this.playing = null;
    if (this.el) for (const b of this.el.querySelectorAll('.wplay')) this.playState(b, false);
  }

  playState(btn, on) {
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('svg').innerHTML = on ? PAUSE : PLAY;
  }

  toggleAudio(key, btn) {
    const was = this.playing;
    this.stopAudio();
    if (was === key) return;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.addEventListener('ended', () => this.stopAudio());
    }
    this.audio.src = BASE + SAMPLE[key][lang];
    track('Vorlesen', { was: 'Hörprobe Startseite', id: key });
    this.audio.play().catch(() => this.stopAudio());
    this.playing = key;
    this.playState(btn, true);
  }

  // ---------------------------------------------------------------- page
  render() {
    const langFocused = !!(document.activeElement && document.activeElement.classList.contains('wlang'));
    const other = lang === 'de' ? 'en' : 'de';
    const en = lang === 'en';
    const img = (src, alt, extra = {}) => h('img', { src: IMG + src, alt, loading: 'lazy', decoding: 'async', ...extra });
    const chapter = (n, cls, kicker, title, text, ...more) => h('section', { class: 'wch ' + cls, 'aria-labelledby': 'wc' + n },
      h('div', { class: 'wctext' },
        h('p', { class: 'wkick' }, h('span', { class: 'wn', text: String(n).padStart(2, '0') }), kicker),
        h('h2', { id: 'wc' + n, text: title }),
        h('p', { class: 'wx', text })),
      ...more);
    const goBtn = (label, what) => h('button', { class: 'btn wbtn', on: { click: () => this.go(what) } }, label, h('span', { 'aria-hidden': 'true', text: ' →' }));
    const playBtn = (key, label) => {
      const b = h('button', { class: 'btn wbtn wplay', 'aria-pressed': 'false', on: { click: () => this.toggleAudio(key, b) } }, svg(PLAY), label);
      return b;
    };

    // time travel: 1530 over today, the slider uncovers it
    const cmp = h('div', { class: 'wcmp', style: '--pos: 55%' },
      img('zeit-heute.webp', t('c2AltNow'), { width: '960', height: '640' }),
      h('div', { class: 'wold' }, img('zeit-1530.webp', t('c2Alt'), { width: '960', height: '640' })),
      h('span', { class: 'wyr l', 'aria-hidden': 'true', text: '1530' }),
      h('span', { class: 'wyr r', 'aria-hidden': 'true', text: t('c2Now') }),
      h('span', { class: 'wknob', 'aria-hidden': 'true' }));
    cmp.append(h('input', { type: 'range', min: '0', max: '100', value: '55', 'aria-label': t('c2Slider'),
      on: { input: (e) => cmp.style.setProperty('--pos', e.target.value + '%') } }));

    this.el.replaceChildren(h('div', { class: 'wpage' },
      // ------------------------------------------------ opening picture with the title over the sky
      h('header', { class: 'wtop' },
        h('div', { class: 'wbrand' }, html(LOGO_SVG), html(WORDMARK)),
        h('button', { class: 'wlang', lang: other, 'aria-label': t('langLabel'), title: t('langLabel'), on: { click: () => setLang(other) }, text: t('langShort') })),
      h('div', { class: 'whero' },
        // in dark mode the Veste at night (the first source that fits wins)
        h('picture', null,
          h('source', { media: `${DARK} and (min-width: 760px)`, srcset: `${IMG}veste-breit-1000-nacht.webp 1000w, ${IMG}veste-breit-1600-nacht.webp 1600w`, sizes: '100vw' }),
          h('source', { media: '(min-width: 760px)', srcset: `${IMG}veste-breit-1000.webp 1000w, ${IMG}veste-breit-1600.webp 1600w`, sizes: '100vw' }),
          h('source', { media: DARK, srcset: IMG + 'veste-hoch-nacht.webp' }),
          h('img', { src: IMG + 'veste-hoch.webp', alt: t('wHeroAlt'), width: '900', height: '1500', fetchpriority: 'high', decoding: 'async' })),
        h('div', { class: 'whtext' },
          h('p', { class: 'wkick', text: t('wKicker') }),
          h('h1', { id: 'wTitle', tabindex: '-1', text: t('wTitle') }),
          h('p', { class: 'wlead', text: t('wLead') })),
        // what the page (and the map) offers, at a glance: each chip scrolls to its chapter
        h('nav', { class: 'wfeat', 'aria-label': t('wScroll') },
          h('ul', null, FEATURES.map(([icon, key, target]) => h('li', null,
            h('button', { class: 'wchip', type: 'button', on: { click: () => this.jump(target) } },
              h('span', { class: 'wfi', 'aria-hidden': 'true', text: icon }), t(key))))))),

      // ------------------------------------------------ the teaser film (loads only on a tap)
      h('section', { class: 'wch wfilm', 'aria-labelledby': 'wcFilm' },
        h('div', { class: 'wctext' }, h('p', { class: 'wkick', text: t('tvKick') }), h('h2', { id: 'wcFilm', text: t('tvTitle') })),
        teaserBlock({ where: 'Startseite' })),

      // ------------------------------------------------ 01 landmarks
      chapter(1, 'c1', t('c1K'), t('c1T'), t('c1X'),
        this.gal = h('ul', { class: 'wgal', 'aria-label': t('c1K'), on: { scroll: () => this.galNav() } },
          GALLERY.map(([id, de, enName]) => {
            const name = en ? enName : de;
            return h('li', null, h('button', { class: 'wcard', 'aria-label': t('c1Card', { name }), on: { click: () => this.go('lm:' + id) } },
              h('picture', null,
                h('source', { media: DARK, srcset: `${IMG}g-${id}-nacht.webp` }),
                img(`g-${id}.webp`, '', { width: '600', height: '450' })),
              h('span', { class: 'wcname', 'aria-hidden': 'true', text: name })));
          })),
        h('div', { class: 'wgnav' },
          h('p', { class: 'wswipe', 'aria-hidden': 'true', text: t('c1Swipe') + ' →' }),
          // on a screen with a mouse: buttons to page through the cards
          this.galPrev = h('button', { class: 'btn wgbtn', type: 'button', 'aria-label': t('c1Prev'), text: '←', on: { click: () => this.galStep(-1) } }),
          this.galNext = h('button', { class: 'btn wgbtn', type: 'button', 'aria-label': t('c1Next'), text: '→', on: { click: () => this.galStep(1) } }))),

      // ------------------------------------------------ 02 time travel
      chapter(2, 'c2 split', t('c2K'), t('c2T'), t('c2X'), h('div', { class: 'wmedia' }, cmp, h('div', { class: 'wacts' }, goBtn(t('c2Go'), 'time')))),

      // ------------------------------------------------ 03 audio tours
      chapter(3, 'c3 split rev', t('c3K'), t('c3T'), t('c3X'),
        h('div', { class: 'wmedia' },
          h('ol', { class: 'wtours' }, TOURS.map(([de, enT, n]) => h('li', null, h('span', { class: 'wtn', text: en ? enT : de }), h('span', { class: 'wts', text: t('c3Stops', { n }) })))),
          h('div', { class: 'wacts' }, playBtn('tour', t('c3Play')), goBtn(t('c3Go'), 'tours')))),

      // ------------------------------------------------ 04 kids
      chapter(4, 'c4 split', t('c4K'), t('c4T'), t('c4X'),
        h('div', { class: 'wmedia' },
          h('div', { class: 'wbadges', 'aria-hidden': 'true' }, BADGES.map((b) => h('span', { text: b }))),
          h('div', { class: 'wacts' }, playBtn('kids', t('c4Play')), goBtn(t('c4Go'), 'kids')))),

      // ------------------------------------------------ 05 day and night
      chapter(5, 'c5', t('c5K'), t('c5T'), t('c5X'),
        h('div', { class: 'wnight' }, img('nacht.webp', t('c5Alt'), { width: '1100', height: '733' })),
        h('div', { class: 'wacts' }, goBtn(t('c5Go'), 'night'))),

      // ------------------------------------------------ the end: open the map
      h('section', { class: 'wend', 'aria-labelledby': 'wEnd' },
        html(LOGO_SVG),
        h('h2', { id: 'wEnd', text: t('wEnd') }),
        h('p', { class: 'wx', text: t('wMore') })),
      h('div', { class: 'wgo' },
        h('button', { class: 'btn primary wopen', on: { click: () => this.go('map') } }, t('wOpen'), h('span', { 'aria-hidden': 'true', text: ' →' })),
        h('p', { class: 'wstate', id: 'wState', text: this.stateText() })),
      h('footer', { class: 'wfoot' },
        h('p', { class: 'wnotoff', text: t('notOfficial') }),
        t('credit') + ': Bayer. Vermessungsverwaltung · OpenStreetMap · gtfs.de · ',
        h('a', { href: 'impressum.html', text: t('imprint') }), ' · ',
        h('a', { href: 'datenschutz.html', text: t('privacyPolicy') }))));
    if (langFocused) this.el.querySelector('.wlang').focus({ preventScroll: true }); // after switching the language
    requestAnimationFrame(() => this.galNav());
  }

  /** a chip on the opening picture: scroll to its chapter, its title takes the focus */
  jump(id) {
    const head = this.el.querySelector('#' + id);
    if (!head) return;
    const sec = head.closest('section') || head;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.el.scrollTo({ top: sec.offsetTop - 8, behavior: smooth ? 'smooth' : 'auto' });
    head.tabIndex = -1;
    head.focus({ preventScroll: true });
    track('Startseite', { knopf: 'Überblick ' + ({ wcFilm: 'Film', wc1: 'Wahrzeichen', wc2: 'Zeitreise', wc3: 'Touren', wc4: 'Kinder', wc5: 'Nacht' }[id] || id) });
  }

  /** the gallery's buttons: one screenful of cards further, not past either end */
  galStep(dir) {
    const g = this.gal;
    const card = g.querySelector('li');
    const step = card ? card.getBoundingClientRect().width + 12 : 300;
    const n = Math.max(1, Math.floor((g.clientWidth - 40) / step));
    g.scrollBy({ left: dir * n * step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  galNav() {
    const g = this.gal;
    if (!g || !this.galPrev) return;
    this.galPrev.disabled = g.scrollLeft < 4;
    this.galNext.disabled = g.scrollLeft + g.clientWidth > g.scrollWidth - 4;
  }
}
