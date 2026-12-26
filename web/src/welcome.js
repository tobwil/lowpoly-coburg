// Start page: shown once, before the map, to first-time visitors who come without a link to a place.
// A short story in five chapters (landmarks, time travel, audio tours, kids and classes, day and night), after the teaser film, each with
// pictures rendered from the map itself, while the map loads behind it. Returning visitors and shared
// links (#…, /s/… pages) go straight to the map; the name in the title bar and "Über" open it again.
// It follows the phone's light or dark mode, with the town by day or at night.
import { t, lang, setLang, onLang } from './i18n.js';
import { h } from './sheet.js';
import { track } from './analytics.js';
import { LOGO_SVG, WORDMARK } from './logo.js';
import { teaserBlock } from './teaser.js';
import { CHANGES, dayLabel } from './news.js';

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
// (titles and stops as in pipeline/tours.json: keep them in step when a tour is added)
const TOURS = [
  ['Altstadt-Rundgang', 'Old Town Walk', 11], ['Auf Luthers Spuren', "In Luther's Footsteps", 6],
  ['Die Herzöge', 'The Dukes', 11], ['Coburg und das britische Königshaus', 'Coburg and the British Royal Family', 11],
  ['Mauer, Tore und Türme', 'Walls, Gates and Towers', 7],
];
// the overview under the opening picture: line icon (like the dock's), title, one line, the chapter it scrolls to
const ICONS = {
  film: '<rect x="1.5" y="3" width="13" height="10"/><path d="M6.5 6v4l3.5-2z"/>',
  lm: '<path d="M4 14.5V6.5l4-5 4 5v8M2 14.5h12M6.5 14.5v-3h3v3M7 7.5h2"/>',
  time: '<path d="M4 1.5h8M4 14.5h8M5 1.5c0 4 6 4.5 6 6.5s-6 2.5-6 6.5M11 1.5c0 4-6 4.5-6 6.5s6 2.5 6 6.5"/>',
  tours: '<path d="M2.5 11V8a5.5 5.5 0 0 1 11 0v3"/><rect x="1.5" y="9.5" width="3" height="5" rx="1"/><rect x="11.5" y="9.5" width="3" height="5" rx="1"/>',
  school: '<circle cx="5.5" cy="4.5" r="2"/><circle cx="11.5" cy="5.5" r="1.6"/><path d="M1.5 14v-1.5a4 4 0 0 1 8 0V14M10.5 9.3a3 3 0 0 1 4 2.8V14"/>',
  kids: '<circle cx="8" cy="8" r="6.5"/><path d="M6 6.2a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.3v.4M8 11.5v.2"/>',
  night: '<path d="M11.5 10.8A5 5 0 0 1 6.2 3a5.2 5.2 0 1 0 7.3 6.7 5 5 0 0 1-2 1.1z"/>',
  faq: '<path d="M2 2.5h12v8.5H7.5l-3.5 3v-3H2z"/><path d="M5 6h6M5 8.5h4"/>',
  live: '<rect x="2.5" y="1.5" width="11" height="10.5" rx="1.5"/><path d="M2.5 7.5h11M5 14.5l1-2.5M11 14.5l-1-2.5"/><circle cx="5.5" cy="10" r=".6"/><circle cx="10.5" cy="10" r=".6"/>',
};
const FEATURES = [
  ['film', 'fFilm', 'oFilm', 'wcFilm'], ['lm', 'fLm', 'oLm', 'wc1'], ['time', 'fTime', 'oTime', 'wc2'],
  ['tours', 'fTours', 'oTours', 'wc3'], ['kids', 'fKids', 'oKids', 'wc4'], ['school', 'fSchool', 'oSchool', 'faqSchool'],
  ['night', 'fNight', 'oNight', 'wc5'],   ['live', 'fLive', 'oLive', 'faqLive'], ['faq', 'fFaq', 'oFaq', 'wcFaq'],
];
// questions first-time visitors ask (also what a search engine shows)
const FAQ = [
  { de: ['Was ist MiniCoburg?', 'Ein 3D-Modell der ganzen Stadt Coburg im Browser, gebaut aus offenen Daten der Bayerischen Vermessungsverwaltung und von OpenStreetMap. MiniCoburg ist ein privates Projekt und kein Angebot der Stadt.'],
    en: ['What is MiniCoburg?', 'A 3D model of the whole town of Coburg in your browser, built from open data of the Bavarian surveying office and OpenStreetMap. MiniCoburg is a private project, not a service of the town.'] },
  { de: ['Kostet das etwas? Brauche ich eine App?', 'Nein. MiniCoburg ist kostenlos, ohne Anmeldung und läuft direkt im Browser, am Handy wie am Computer.'],
    en: ['Does it cost anything? Do I need an app?', 'No. MiniCoburg is free, needs no sign-up and runs right in your browser, on a phone or a computer.'] },
  { de: ['Wie funktionieren die Audio-Touren?', 'Es gibt fünf Rundgänge mit sechs bis elf Stationen. Zu Hause fliegt die Karte von Station zu Station, während eine Stimme erzählt. Vor Ort führt dich dein Standort, und an jeder Station wird vorgelesen.'],
    en: ['How do the audio tours work?', 'There are five walks with six to eleven stops. At home the map flies from stop to stop while a voice tells the story. On site your location guides you and each stop is read aloud when you arrive.'] },
  { de: ['Gibt es etwas für Kinder?', 'Ja, eine ganze Menge. Türmer Hannes erzählt vier der fünf Rundgänge kindgerecht, dazu kommen sechs eigene Kindertouren: rund um die Stadtmauer, die Schlossplatz-Detektive, Gurken-Alex mit seinen Marktgeschichten, die Türme rund um die Stadt, die Spitalvorstadt um 1700 und die Häuser mit zweitem Leben. An jeder Station wartet ein Rätsel mit Abzeichen, in drei Stufen: Knappe für Kindergarten bis Klasse 2 mit Bildantworten, die Hannes vorliest, Wächter für Klasse 3 und 4 und Türmer-Profi ab Klasse 4. Alle Abzeichen sammeln sich im Sammelpass, für jede Tour gibt es eine Urkunde, dazu Sonder-Urkunden und Themen-Abzeichen über mehrere Touren. Unter „Touren“ einfach „Für Kinder“ wählen.'],
    en: ['Is there something for kids?', 'Yes, plenty. Hannes the watchman tells four of the five walks for kids, and there are six tours just for kids: around the town wall, the palace square detectives, Gherkin Alex with his market stories, the towers around town, the Spital suburb around 1700 and the houses with a second life. Every stop has a riddle and a badge, in three levels: Squire for ages 4 to 8 with picture answers that Hannes reads aloud, Guard for ages 8 to 10 and Watchman Pro for ages 9 and up. All badges collect in the badge book, every tour ends with a certificate, and there are special certificates and theme badges across several tours. Under “Tours”, choose “For kids”.'] },
  { de: ['Gibt es etwas zum Ausdrucken?', 'Ja, die Rätselkarte zum Ausdrucken: drei Runden durch die Stadt, von der kleinen Stadtrunde bis zum Abenteuer hinauf zur Veste, auch als Schatzsuche zum Kindergeburtstag. Das Lösungswort vom Papier bringt in der App eine Urkunde.', 'raetselkarte/', 'Zur Rätselkarte'],
    en: ['Is there anything to print?', 'Yes, the printable riddle map (in German): three rounds through the town, from the short town walk to the adventure up to the fortress, also as a treasure hunt for a kids’ birthday party. The code word from the paper earns a certificate in the app.', 'raetselkarte/', 'Open the riddle map'] },
  { id: 'faqSchool',
    de: ['Kann ich mit meiner Klasse oder Kita mitmachen?', 'Ja. Auf der Seite für Lehrkräfte wählst du eine Kindertour, die Rätsel-Stufe und die Gruppen und druckst für jede Gruppe einen QR-Code. Auf den Geräten der Gruppen sind Tour und Stufe dann fest eingestellt, und am Ende zeigt eine Ergebniskarte Abzeichen und Zeit. Für Klassen ohne Handys gibt es Laufzettel, ein Lösungsblatt und Urkunden für alle Kinder. Kostenlos, ohne Anmeldung, und alles bleibt auf den Geräten.', 'schule/', 'Mit der Klasse auf Tour'],
    en: ['Can I bring my class or nursery group?', 'Yes. On the teachers’ page (in German) you pick a kids’ tour, the riddle level and the groups, and print a QR code for each group. On the groups’ devices tour and level are then fixed, and at the end a result card shows badges and time. For classes without phones there are class sheets, a solution sheet and certificates for every child. Free, no sign-up, and everything stays on the devices.', 'schule/', 'Open the teachers’ page'] },
  { de: ['Wie sehe ich das alte Coburg oder die Stadt bei Nacht?', 'Unten auf der Karte führt „Zeitreise“ in die Jahre 1056, 1331, 1530, 1700 und 1900. Der Mond-Knopf rechts schaltet die Nacht ein, mit beleuchteten Fenstern und Wahrzeichen.'],
    en: ['How do I see old Coburg or the town at night?', '“Time travel” at the bottom of the map takes you to 1056, 1331, 1530, 1700 and 1900. The moon button on the right switches to night, with lit windows and landmarks.'] },
  { id: 'faqLive',
    de: ['Sehe ich, wo die Züge gerade fahren?', 'Ja. Unter „Orte“ zeigt „Züge live“ alle Züge mit Ziel, nächstem Halt und Verspätung. Ein Tipp, und die Karte fliegt hin und fährt mit. Auf der Karte selbst sind die Züge erst einmal aus, einschalten lassen sie sich in den Einstellungen.'],
    en: ['Can I see where the trains are right now?', 'Yes. Under “Places”, “Trains live” lists every train with its destination, next stop and delay. Tap one and the map flies there and rides along. On the map itself the trains are off at first; switch them on in the settings.'] },
  { de: ['Finde ich auch Museen, Parkhäuser und Toiletten?', 'Ja, unter „Orte“: Museen, Parkhäuser, öffentliche Toiletten und die Tourist-Info, mit Öffnungszeiten. Dazu die Anreise mit Bahn und Bus.'],
    en: ['Can I find museums, car parks and toilets?', 'Yes, under “Places”: museums, car parks, public toilets and the tourist information, with opening hours, plus how to get here by train and bus.'] },
  { de: ['Was passiert mit meinem Standort?', 'Dein Standort wird nur auf deinem Gerät verwendet und nie übertragen. Die Besucherstatistik zählt ohne Cookies, nur was genutzt wird, nicht wer.'],
    en: ['What happens to my location?', 'Your location is only used on your device and never sent anywhere. The visitor statistics count without cookies: what is used, never who.'] },
  { de: ['Die Karte ruckelt auf meinem Handy. Was tun?', 'In den Einstellungen gibt es den „Leichten Modus“ für ältere Handys. Er läuft flüssiger und ist etwas weniger scharf.'],
    en: ['The map is jerky on my phone. What can I do?', 'Settings has a “Light mode” for older phones. It runs more smoothly and is a little less sharp.'] },
];
const BADGES = ['🌭', '🔭', '👑', '🛡️', '🗝️', '🏰', '🐎', '🔔', '⚔️', '🚂'];
// listening samples: the first stop of the old town walk, grown-up and Hannes' version
const SAMPLE = {
  tour: { de: 'audio/tours/altstadt-00-de-f5ab299ea0.mp3', en: 'audio/tours/altstadt-00-en-2865a51c8e.mp3' },
  kids: { de: 'audio/tours/altstadt-k00-de-3e5a22dc84.mp3', en: 'audio/tours/altstadt-k00-en-f52220e4d6.mp3' },
};

const svg = (d, box = '0 0 24 24') => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', box);
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = d;
  return el;
};
const PLAY = '<path d="M8 5.5v13l10-6.5z" fill="currentColor"/>';
const PAUSE = '<path d="M8 5.5v13M16 5.5v13" stroke-width="3"/>';
const html = (s) => { const d = document.createElement('div'); d.innerHTML = s; return d.firstElementChild; };

export class Welcome {
  /** onGo(what): 'map', 'tours', 'kids', 'time', 'night', 'news' or 'lm:<id>' */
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
      // ------------------------------------------------ opening picture (the old town as a model) with the title
      h('header', { class: 'wtop' },
        h('div', { class: 'wbrand' }, html(LOGO_SVG), html(WORDMARK)),
        h('button', { class: 'wlang', lang: other, 'aria-label': t('langLabel'), title: t('langLabel'), on: { click: () => setLang(other) }, text: t('langShort') })),
      h('div', { class: 'whero' },
        // in dark mode the old town at night (the first source that fits wins)
        h('picture', null,
          h('source', { media: `${DARK} and (min-width: 760px)`, srcset: `${IMG}altstadt-breit-1200-nacht.webp 1200w, ${IMG}altstadt-breit-2400-nacht.webp 2400w`, sizes: '100vw' }),
          h('source', { media: '(min-width: 760px)', srcset: `${IMG}altstadt-breit-1200.webp 1200w, ${IMG}altstadt-breit-2400.webp 2400w`, sizes: '100vw' }),
          h('source', { media: DARK, srcset: IMG + 'altstadt-hoch-nacht.webp' }),
          h('img', { src: IMG + 'altstadt-hoch.webp', alt: t('wHeroAlt'), width: '1080', height: '1800', fetchpriority: 'high', decoding: 'async' })),
        h('div', { class: 'whtext' },
          h('p', { class: 'wkick', text: t('wKicker') }),
          h('h1', { id: 'wTitle', tabindex: '-1', text: t('wTitle') }),
          h('p', { class: 'wlead', text: t('wLead') })),
        h('button', { class: 'wcue', type: 'button', on: { click: () => this.jump('wcOver') } }, t('wScroll'), h('span', { 'aria-hidden': 'true', text: ' ↓' }))),

      // ------------------------------------------------ what awaits you: one line each, a tap scrolls to the chapter
      h('nav', { class: 'wch wover', 'aria-labelledby': 'wcOver' },
        h('h2', { class: 'wkick', id: 'wcOver', text: t('wScroll') }),
        h('ul', null, FEATURES.map(([icon, key, line, target]) => h('li', null,
          h('button', { class: 'wrow', type: 'button', on: { click: () => this.jump(target) } },
            svg(ICONS[icon], '0 0 16 16'),
            h('span', { class: 'wrt' }, h('b', { text: t(key) }), h('span', { text: t(line) })),
            h('span', { class: 'warr', 'aria-hidden': 'true', text: '↓' })))))),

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
          h('div', { class: 'wacts' }, playBtn('kids', t('c4Play')), goBtn(t('c4Go'), 'kids'),
            h('a', { class: 'btn wbtn', href: 'raetselkarte/' }, t('c4Print')),
            h('a', { class: 'btn wbtn', href: 'schule/' }, t('c4School'))))),

      // ------------------------------------------------ 05 day and night
      chapter(5, 'c5', t('c5K'), t('c5T'), t('c5X'),
        h('div', { class: 'wnight' }, img('nacht.webp', t('c5Alt'), { width: '1100', height: '733' })),
        h('div', { class: 'wacts' }, goBtn(t('c5Go'), 'night'))),

      // ------------------------------------------------ questions and answers
      h('section', { class: 'wch wfaq', 'aria-labelledby': 'wcFaq' },
        h('div', { class: 'wctext' }, h('p', { class: 'wkick', text: t('fFaq') }), h('h2', { id: 'wcFaq', text: t('faqT') })),
        h('div', { class: 'wqa' }, FAQ.map((f) => {
          const [q, a, href, more] = f[lang] || f.de;
          return h('details', f.id ? { id: f.id } : null, h('summary', null, h('span', { text: q })),
            h('p', null, a, ...(href ? [' ', h('a', { href, text: more + ' →' })] : [])));
        }))),

      // ------------------------------------------------ the end: open the map
      h('section', { class: 'wend', 'aria-labelledby': 'wEnd' },
        html(LOGO_SVG),
        h('h2', { id: 'wEnd', text: t('wEnd') }),
        h('p', { class: 'wx', text: t('wMore') }),
        // what's new, for those who come back to the start page (the panel opens over the map)
        h('p', { class: 'wnews' }, h('button', { class: 'link', type: 'button', on: { click: () => this.go('news') } },
          t('wNews'), h('span', { text: ', ' + t('wNewsLast', { d: dayLabel(CHANGES[0].date) }) }), h('span', { 'aria-hidden': 'true', text: ' →' })))),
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
    if (head.tagName === 'DETAILS') head.open = true; // a question: open its answer
    // its chapter (.wch; not closest('section'): the start page itself is a section, so the overview's
    // heading, which sits in a nav, found the page and scrolled to its top)
    const sec = head.tagName === 'DETAILS' ? head : head.closest('.wch') || head;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.el.scrollTo({ top: sec.offsetTop - 8, behavior: smooth ? 'smooth' : 'auto' });
    head.tabIndex = -1;
    head.focus({ preventScroll: true });
    if (id !== 'wcOver') track('Startseite', { knopf: 'Überblick ' + ({ wcFilm: 'Film', wc1: 'Wahrzeichen', wc2: 'Zeitreise', wc3: 'Touren', wc4: 'Kinder', wc5: 'Nacht', wcFaq: 'Fragen', faqLive: 'Züge live', faqSchool: 'Schule' }[id] || id) });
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
