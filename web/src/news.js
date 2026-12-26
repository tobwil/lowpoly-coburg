// "What's new": the changes visitors notice, one block per day, newest first (src/changelog.json).
// The same file feeds the text page /neu/ (/en/whats-new/, scripts/seo-pages.mjs) and CHANGELOG.md in the
// repository (scripts/changelog-md.mjs). New entry: add it to the top day in changelog.json, German and English,
// in the words of a visitor; "go" (optional) is a target of goTo() in main.js (tours, kids, time, night,
// landmarks, film, lm:<id>) and adds a "Show" button.
import CHANGES from './changelog.json';
import { t, lang } from './i18n.js';
import { h } from './sheet.js';

export { CHANGES };

export function dayLabel(iso) {
  const d = new Date(iso + 'T12:00:00');
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

function dayList(day, go) {
  return h('ul', { class: 'news' }, day.items.map((it) => h('li', null,
    h('span', { text: it[lang] || it.de }),
    it.go && go ? [' ', h('button', { class: 'link', 'aria-label': t('newsGoLabel', { x: it[lang] || it.de }), on: { click: () => go(it.go) }, text: t('newsGo') })] : null,
  )));
}

/** the latest day, for the info menu */
export function newsBlock(showAll, go) {
  const day = CHANGES[0];
  return h('div', { class: 'sec' },
    h('h3', { text: t('newsTitle') }),
    h('p', { class: 'small muted', style: 'margin:0 0 4px', text: dayLabel(day.date) }),
    dayList(day, go),
    h('p', { style: 'margin:8px 0 0' }, h('button', { class: 'btn', on: { click: showAll }, text: t('newsAll') })));
}

/** all days */
export function newsView(go) {
  return {
    key: 'news',
    title: () => t('newsTitle'),
    render(body) {
      body.append(h('div', { class: 'sec small muted', text: t('newsIntro') }));
      for (const day of CHANGES) body.append(h('section', { class: 'sec' }, h('h3', { text: dayLabel(day.date) }), dayList(day, go)));
      body.append(h('div', { class: 'sec small' }, h('a', { href: t('newsHref'), text: t('newsText') })));
    },
  };
}
