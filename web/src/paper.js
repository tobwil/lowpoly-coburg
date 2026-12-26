// Rätselkarte: the printable riddle maps (public/raetselkarte/, made by scripts/raetselkarte/). The solution word of a
// round, typed in here, fills the badge book of that round and so brings the certificate. The rounds are made of
// stops of the old-town kids' tour; their badges are kept apart (tour id "karte-<round>"). The Laufzettel of the
// teacher page (src/laufzettel.js) has a word per kids tour (paper-words.json): it brings the badges of that tour.
import { t, pick, lang } from './i18n.js';
import { h, ico } from './sheet.js';
import { track } from './analytics.js';
import { badgeBookView, earnAll, allBadges } from './kids.js';
import ROUNDS from './paper-rounds.json';
import WORDS from './paper-words.json'; // the Laufzettel of the teacher page: a word per kids tour

export const PAPER_URL = import.meta.env.BASE_URL + 'raetselkarte/';

/** a round of the riddle map as a tour object for the badge book (null if the old-town tour has no kids' version) */
export function paperTour(app, key) {
  const rd = ROUNDS[key];
  const alt = app.tours.find((x) => x.id === 'altstadt');
  if (!rd || !alt || !alt.kids) return null;
  const stops = rd.stops.map((lm) => alt.stops.find((s) => s.lm === lm && s.kids)).filter(Boolean);
  if (stops.length !== rd.stops.length) return null;
  return { id: 'karte-' + key, paper: true, kids: { de: { title: rd.de }, en: { title: rd.en } }, stops };
}

/** "St. ä-dt-Tore!" → "STADTTORE" (letters only; umlauts and ß as on the paper boxes) */
const clean = (s) => s.toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/ß/g, 'SS').replace(/[^A-Z]/g, '');

export function paperView(app) {
  let msg = '', typed = '';
  return {
    key: 'paper',
    title: () => t('paperTitle'),
    render(body) {
      const input = h('input', { type: 'text', id: 'paperWord', maxlength: '20', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
        'aria-describedby': 'paperMsg', value: typed, on: { input: (e) => { typed = e.target.value; } }, style: 'text-transform:uppercase;letter-spacing:.12em;font-weight:bold' });
      const check = (e) => {
        e.preventDefault();
        const w = clean(input.value);
        if (!w) return;
        const key = Object.keys(ROUNDS).find((k) => ROUNDS[k].word === w);
        // a Laufzettel (teacher page /schule/): the word of a kids tour brings that tour's badges
        const lz = !key && Object.keys(WORDS).find((k) => k[0] !== '_' && WORDS[k] === w);
        const tour = key ? paperTour(app, key) : lz ? app.tours.find((x) => x.id === lz && x.kids) : null;
        if (!tour) {
          msg = t('paperWrong');
          track('Rätselkarte Lösungswort', { runde: 'falsch' });
          app.sheet.render();
          app.sheet.announce(msg);
          setTimeout(() => { const el = document.getElementById('paperWord'); if (el) el.focus(); });
          return;
        }
        msg = '';
        earnAll(tour, !!lz);
        track('Rätselkarte Lösungswort', { runde: key || 'laufzettel-' + lz });
        app.sheet.show(badgeBookView(app, tour));
      };
      body.append(h('div', { class: 'sec' },
        h('p', { style: 'margin:0 0 8px', text: t('paperIntro') }),
        h('a', { class: 'btn', href: PAPER_URL, target: '_blank', rel: 'noopener' }, ico('🖨'), ' ' + t('paperOpen'))));
      body.append(h('form', { class: 'sec', on: { submit: check } },
        h('label', { for: 'paperWord', style: 'display:block;font-weight:bold;margin-bottom:4px', text: t('paperWordLabel') }),
        h('div', { class: 'actions' }, input, h('button', { class: 'btn primary', type: 'submit', text: t('paperCheck') })),
        h('p', { id: 'paperMsg', class: 'small', style: 'margin:6px 0 0;min-height:1.2em', text: msg })));
      // rounds already solved: straight to their certificate
      const done = Object.keys(ROUNDS).map((k) => paperTour(app, k)).filter((tour) => tour && allBadges(tour));
      if (done.length) {
        body.append(h('div', { class: 'sec' },
          h('h3', { style: 'font-size:14px', text: t('paperDone') }),
          h('div', { class: 'actions' }, ...done.map((tour) => h('button', { class: 'btn', on: { click: () => app.sheet.show(badgeBookView(app, tour)) } },
            ico('📜'), ' ' + pick(tour.kids).title)))));
      }
      if (lang === 'en') body.append(h('div', { class: 'sec muted small', text: t('paperGerman') }));
    },
  };
}
