// Schulmodus in the panel (state in school.js): the box above the tour list, the team name, the result card a
// group shows its teacher, and ending the class run with the teacher's code.
import { t, pick } from './i18n.js';
import { h, ico } from './sheet.js';
import { track } from './analytics.js';
import { school, TEAMS, setTeam, endSchool, markDone, cleanTeam } from './school.js';
import { LEVELS, levelName, kidsLevel, badgeCount, badgeTotal, badgeBookView, classResult, resumeStop } from './kids.js';

const lvLabel = () => LEVELS[kidsLevel() - 1].icon + ' ' + levelName(kidsLevel());
export const schoolTour = (app) => { const s = school(); return s ? app.tours.find((x) => x.id === s.tour) || null : null; };

function duration(ms) {
  const m = Math.max(1, Math.round(ms / 60e3)), hrs = Math.floor(m / 60);
  return hrs ? t('durHM', { h: hrs, m: m % 60 }) : t('durM', { m });
}

/** "Team Falke · Stufe Wächter": one line above a stop of the class tour */
export function schoolLine() {
  const s = school();
  return h('div', { class: 'schoolline small' }, ico('🏫'), ' ' + (s.team ? t('schoolTeam', { team: s.team }) + ' · ' : '') + lvLabel());
}

/** the group names itself: a name to tap, or one of its own */
function teamPicker(app) {
  let own = '';
  const use = (name) => { name = cleanTeam(name); if (!name) return; setTeam(name); app.sheet.render(); app.sheet.announce(t('schoolTeam', { team: name })); };
  const input = h('input', { type: 'text', id: 'teamOwn', maxlength: '24', autocomplete: 'off', on: { input: (e) => { own = e.target.value; } } });
  return h('div', { class: 'teampick' },
    h('p', { style: 'margin:8px 0 6px;font-weight:bold', text: t('schoolTeamAsk') }),
    h('div', { class: 'teams' }, ...TEAMS.map((n) => h('button', { class: 'btn', on: { click: () => use(n) }, text: n }))),
    h('form', { class: 'actions', style: 'margin-top:8px', on: { submit: (e) => { e.preventDefault(); use(own); } } },
      h('label', { for: 'teamOwn', class: 'small', style: 'align-self:center', text: t('schoolTeamOwn') }), input,
      h('button', { class: 'btn', type: 'submit', text: t('schoolTeamOk') })));
}

/** the box at the top of the tour list while a class run is on */
export function schoolBox(app) {
  const s = school(), tour = schoolTour(app);
  const title = tour ? pick(tour.kids).title : s.tour;
  return h('div', { class: 'sec kidsswitch school' },
    h('h3', { style: 'margin:0 0 4px;font-size:15px' }, ico('🏫'), ' ' + t('schoolTitle')),
    h('p', { style: 'margin:0', text: (s.team ? t('schoolTeam', { team: s.team }) + ' · ' : '') + lvLabel() + ' · ' + title }),
    h('p', { class: 'muted small', style: 'margin:2px 0 0', text: t('schoolSet') }),
    s.team ? null : teamPicker(app),
    tour ? h('div', { class: 'actions', style: 'margin-top:8px' },
      h('button', { class: 'btn primary', on: { click: () => app.startTour(tour, resumeStop(tour), { push: true }) } }, ico('▶'), ' ' + t(badgeCount(tour) ? 'schoolGo' : 'tourStart')),
      h('button', { class: 'btn', on: { click: () => app.sheet.show(resultView(app)) } }, ico('🏁'), ' ' + t('schoolResultBtn')),
      h('button', { class: 'btn', on: { click: () => app.sheet.show(badgeBookView(app, tour)) } }, ico('🏅'), ' ' + t('badgeCount', { n: badgeCount(tour), m: badgeTotal(tour) }))) : null,
    h('button', { class: 'link small', style: 'margin-top:10px', on: { click: () => app.sheet.show(endView(app)) } }, t('schoolEnd')));
}

/** what the group has done: badges, right at the first try, on the spot, the closing riddle and the time */
export function resultCard(app, tour) {
  const s = school(), r = classResult(tour);
  if (r.done) markDone();
  const ms = (s.done || Date.now()) - s.t0;
  const row = (icon, label, value) => h('li', null, h('span', { class: 'ri', 'aria-hidden': 'true', text: icon }), h('span', { class: 'rl', text: label }), h('b', { text: value }));
  return h('div', { class: 'sec result' + (r.done ? ' done' : '') },
    h('h3', null, ico('🏁'), ' ' + (s.team ? t('resTitle', { team: s.team }) : t('resTitleNo'))),
    h('p', { class: 'small', style: 'margin:0 0 6px', text: pick(tour.kids).title + ' · ' + lvLabel() }),
    h('ul', { class: 'reslist' },
      row('🏅', t('resBadges'), t('resOf', { n: r.got, m: r.n })),
      row('🎯', t('resFirst'), t('resOf', { n: r.first, m: r.got })),
      row('📍', t('resSite'), t('resOf', { n: r.site, m: r.got })),
      r.fin ? row('🧩', t('finaleTitle'), t(r.finWon ? 'resFinYes' : 'resFinNo')) : null,
      row('⏱', t(r.done ? 'resTime' : 'resTimeRun'), duration(ms))),
    h('p', { style: 'margin:8px 0 0;font-weight:' + (r.done ? 'bold' : 'normal'), text: t(r.done ? 'resDone' : 'resOpen') }),
    r.done ? h('button', { class: 'btn primary', style: 'margin-top:8px', on: { click: () => app.sheet.show(badgeBookView(app, tour)) } }, ico('📜'), ' ' + t('certReady')) : null);
}

export function resultView(app) {
  return {
    key: 'schoolResult',
    title: () => t('schoolResultBtn'),
    render(body) {
      const tour = schoolTour(app);
      if (tour && school()) body.append(resultCard(app, tour));
    },
  };
}

/** end the class run: with the teacher's code; then the page starts afresh, with the child's own badges */
export function endView(app) {
  let msg = '', typed = '';
  return {
    key: 'schoolEnd',
    title: () => t('schoolEnd'),
    render(body) {
      const s = school();
      if (!s) { body.append(h('div', { class: 'sec', text: t('schoolOver') })); return; }
      const finish = () => {
        track('Schulmodus beendet', { tour: s.tour, stufe: String(s.level) });
        app.sheet.close(); // ends the tour, so the reload does not bring it back
        location.replace(location.pathname + location.search); // a fresh start, without the class tour in the address
      };
      if (!s.code) {
        body.append(h('div', { class: 'sec' }, h('p', { style: 'margin:0 0 8px', text: t('schoolEndNoCode') }),
          h('button', { class: 'btn primary', on: { click: () => { if (endSchool('')) finish(); } }, text: t('schoolEndBtn') })));
        return;
      }
      const input = h('input', { type: 'text', id: 'schoolCode', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', autocomplete: 'off',
        value: typed, 'aria-describedby': 'schoolMsg', style: 'width:6em;letter-spacing:.2em;font-weight:bold', on: { input: (e) => { typed = e.target.value; } } });
      body.append(h('form', { class: 'sec', on: { submit: (e) => {
        e.preventDefault();
        if (endSchool(input.value)) { finish(); return; }
        msg = t('schoolCodeWrong');
        app.sheet.render();
        app.sheet.announce(msg);
        setTimeout(() => { const el = document.getElementById('schoolCode'); if (el) el.focus(); });
      } } },
        h('p', { style: 'margin:0 0 8px', text: t('schoolEndHow') }),
        h('label', { for: 'schoolCode', style: 'display:block;font-weight:bold;margin-bottom:4px', text: t('schoolCode') }),
        h('div', { class: 'actions' }, input, h('button', { class: 'btn primary', type: 'submit', text: t('schoolEndBtn') })),
        h('p', { id: 'schoolMsg', class: 'small', style: 'margin:6px 0 0;min-height:1.2em', text: msg })));
      body.append(h('div', { class: 'sec muted small', text: t('schoolAutoEnd') }));
    },
  };
}
