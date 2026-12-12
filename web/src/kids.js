// Kindermodus: the tours told by Hannes, the (made-up) watchman of the Spitaltor, with a riddle and a badge per stop.
// Texts come from pipeline/tours_kids.json (tour.kids, stop.kids). Badges are kept in localStorage only.
import { t, pick, lang } from './i18n.js';
import { drawSignature, drawSeal } from './signature.js';
import { track } from './analytics.js';
import { h, ico } from './sheet.js';
import { lmName } from './places.js';
import { imageFile, sendImage, canShareFiles, linkFor } from './share.js';

const K_ON = 'coburg-kids', K_BADGES = 'coburg-badges', K_NAME = 'coburg-kidname';

function load(key) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* storage unavailable */ } }

let on = load(K_ON) === '1';
// read again each time, so another tab (or a reset) is picked up
function readBadges() { try { return JSON.parse(load(K_BADGES) || '{}') || {}; } catch { return {}; } }
const tried = new Map(); // "tour/i" → Set of wrong answers (this visit only)
let fresh = ''; // "tour/i" of a badge earned just now (pop animation once)

export function kidsOn() { return on; }
export function setKidsOn(v) { on = !!v; save(K_ON, on ? '1' : null); }
/** the tour is shown in its kids version */
export function kidsActive(tour) { return on && !!(tour && tour.kids); }

function got(tour) { return readBadges()[tour.id] || {}; }
export function hasBadge(tour, i) { return !!got(tour)[i]; }
export function badgeCount(tour) { return tour.stops.filter((s, i) => s.kids && hasBadge(tour, i)).length; }
export function badgeTotal(tour) { return tour.stops.filter((s) => s.kids).length; }
export function allBadges(tour) { return badgeTotal(tour) > 0 && badgeCount(tour) === badgeTotal(tour); }

function earn(tour, i) {
  const all = readBadges();
  all[tour.id] = { ...(all[tour.id] || {}), [i]: new Date().toISOString().slice(0, 10) };
  save(K_BADGES, JSON.stringify(all));
}

/** every badge of a tour at once (the solution word of a printed riddle map, see paper.js) */
export function earnAll(tour) {
  const all = readBadges();
  const day = new Date().toISOString().slice(0, 10);
  all[tour.id] = { ...(all[tour.id] || {}) };
  tour.stops.forEach((s, i) => { if (s.kids && !all[tour.id][i]) all[tour.id][i] = day; });
  save(K_BADGES, JSON.stringify(all));
}

function resetBadges(tour) {
  const all = readBadges();
  delete all[tour.id];
  save(K_BADGES, JSON.stringify(all));
  for (const k of [...tried.keys()]) if (k.startsWith(tour.id + '/')) tried.delete(k);
}

/** text read aloud / shown for a stop in kids mode: the story, then the riddle */
export function kidsSpeech(stop) {
  const k = pick(stop.kids);
  return `${k.text} ${t('riddle')}: ${k.q}`;
}

/** the riddle card under the story; rerender() redraws the sheet */
export function riddleCard(app, tour, i, rerender) {
  const stop = tour.stops[i];
  const k = pick(stop.kids);
  const key = `${tour.id}/${i}`;
  const solved = hasBadge(tour, i);
  const wrong = tried.get(key) || new Set();
  const isNew = fresh === key;
  if (isNew) fresh = '';
  const badge = h('div', { class: 'kbadge' + (isNew ? ' pop' : '') },
    h('span', { class: 'ico', 'aria-hidden': 'true', text: stop.kids.icon }), h('b', { text: k.badge }));
  const answers = h('div', { class: 'answers' }, ...k.a.map((a, n) => {
    const right = n === stop.kids.ok;
    const cls = solved && right ? 'btn answer right' : wrong.has(n) ? 'btn answer wrong' : 'btn answer';
    return h('button', {
      class: cls, disabled: solved || wrong.has(n),
      on: { click: () => {
        if (right) { earn(tour, i); fresh = key; track('Abzeichen', { tour: tour.id, station: String(i + 1) }); } else { wrong.add(n); tried.set(key, wrong); }
        rerender();
        app.sheet.announce(right ? `${t('riddleRight')} ${k.badge}` : t('riddleWrong', { hint: k.hint }));
        // the answer's result (badge, share, certificate; or the hint) may lie under the buttons below the text
        const card = app.sheet.body.querySelector('.sec.riddle');
        const res = card && card.querySelector(right ? '.won' : '.hint');
        if (res) app.sheet.reveal(res, card);
      } },
    }, a);
  }));
  const lastWrong = !solved && wrong.size > 0;
  return h('div', { class: 'sec riddle' },
    h('h3', null, ico('❓'), ' ' + t('riddle')),
    h('p', { class: 'q', text: k.q }),
    answers,
    lastWrong ? h('p', { class: 'hint', text: t('riddleWrong', { hint: k.hint }) }) : null,
    solved ? h('div', { class: 'won' }, h('span', { text: t(isNew ? 'riddleRight' : 'badgeHave') }), badge) : null,
    solved ? badgeShareBtn(tour, i) : null,
    solved && allBadges(tour) ? h('button', { class: 'btn primary', style: 'margin-top:8px', on: { click: () => app.sheet.show(badgeBookView(app, tour)) } }, ico('📜'), ' ' + t('certReady')) : null);
}

/** a badge name that may wrap after "/" and "-" (Burgfräulein/<wbr>Burgherr) in a narrow tile */
function breakable(s) {
  return String(s).split(/(?<=[/-])/).flatMap((part, i) => (i ? [h('wbr'), part] : [part]));
}

/** "Mein Abzeichen-Heft": the badges of one tour, and the certificate once all are there */
/** a slot of the badge book opens its stop; a printed round (paper.js) is no tour of its own, so in the old-town tour */
function openStop(app, tour, stop, i) {
  if (!tour.paper) { app.startTour(tour, i, { push: true }); return; }
  const alt = app.tours.find((x) => x.id === 'altstadt');
  if (alt) app.startTour(alt, alt.stops.indexOf(stop), { push: true });
}

export function badgeBookView(app, tour) {
  // "Veste Coburg (Coburg Fortress)": the certificate has room for the English part only
  stationName = (stop) => {
    const lm = app.lmByName.get(stop.lm);
    const n = lm ? lmName(lm) : stop.lm;
    const m = n.match(/^.+ \((.+)\)$/);
    return m ? m[1] : n;
  };
  return {
    key: 'badges',
    title: () => t('badges'),
    render(body) {
      const kt = pick(tour.kids);
      body.append(h('div', { class: 'sec' },
        h('h3', { style: 'font-size:14px', text: kt.title }),
        h('p', { class: 'muted small', style: 'margin:0 0 8px', text: t('badgesIntro') }),
        h('div', { class: 'muted', text: t('badgeCount', { n: badgeCount(tour), m: badgeTotal(tour) }) })));
      const grid = h('ol', { class: 'badgegrid' }, ...tour.stops.map((stop, i) => {
        if (!stop.kids) return null;
        const k = pick(stop.kids);
        const have = hasBadge(tour, i);
        const lm = app.lmByName.get(stop.lm);
        return h('li', { class: have ? 'have' : '' },
          h('button', { class: 'slot', title: lm ? lmName(lm) : stop.lm,
            'aria-label': t('badgeSlot', { i: i + 1, name: lm ? lmName(lm) : stop.lm, badge: have ? k.badge : t('badgeMissing') }),
            on: { click: () => openStop(app, tour, stop, i) } },
            h('span', { class: 'ico', 'aria-hidden': 'true', text: have ? stop.kids.icon : '?' }),
            h('span', { class: 'nm' }, breakable(have ? k.badge : t('badgeMissing'))),
            h('span', { class: 'no', text: String(i + 1) })));
      }));
      body.append(h('div', { class: 'sec' }, grid));
      if (allBadges(tour)) {
        const name = h('input', { type: 'text', id: 'certName', maxlength: '40', value: load(K_NAME) || '', placeholder: t('certAnon'), autocomplete: 'given-name',
          on: { input: (e) => {
            save(K_NAME, e.target.value.trim() || null);
            clearTimeout(certTimer); certTimer = setTimeout(() => prepCert(tour, e.target.value), 300);
          } } });
        prepCert(tour, name.value);
        body.append(h('div', { class: 'sec' },
          h('h3', null, ico('📜'), ' ' + t('certTitle')),
          h('label', { for: 'certName', class: 'small muted', style: 'display:block;margin-bottom:4px', text: t('certName') }), name,
          h('div', { class: 'actions', style: 'margin-top:8px' },
            canShareFiles() ? h('button', { class: 'btn primary', on: { click: () => shareCert(tour, name.value) } }, t('certShare') + '…') : null,
            h('button', { class: 'btn' + (canShareFiles() ? '' : ' primary'), on: { click: () => downloadCert(tour, name.value) } }, ico('⬇'), ' ' + t('certDownload')),
            h('button', { class: 'btn', on: { click: () => printCert(tour, name.value) } }, ico('🖨'), ' ' + t('certPrint')))));
      }
      if (badgeCount(tour) > 0) {
        body.append(h('div', { class: 'sec' }, h('button', { class: 'link small muted', on: { click: () => {
          if (confirm(t('badgesResetAsk'))) { resetBadges(tour); app.sheet.render(); }
        } } }, t('badgesReset'))));
      }
    },
  };
}

// ---------------------------------------------------------------- certificate (drawn on a canvas, nothing leaves the device)
let stationName = (stop) => stop.lm; // set by the badge book, where the landmark names are known

/** up to two lines of text that fit into width w (breaks at spaces, after "-" and "/") */
function wrap(g, text, w) {
  const parts = text.split(/(?<=[\s/-])/);
  const lines = [''];
  for (const p of parts) {
    const cur = lines[lines.length - 1];
    if (cur && g.measureText((cur + p).trim()).width > w && lines.length < 2) lines.push(p);
    else lines[lines.length - 1] = cur + p;
  }
  return lines.map((l) => l.trim());
}

function certCanvas(tour, name) {
  const W = 1600, H = 1131; // A4 landscape
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const ink = '#2b2622', accent = '#b4513a', paper = '#fbf6ec', muted = '#6b6258';
  g.fillStyle = paper; g.fillRect(0, 0, W, H);
  g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(62, 62, W - 124, H - 124);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const serif = 'Georgia, "Times New Roman", serif';
  const emoji = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.fillStyle = accent; g.font = `bold 84px ${serif}`;
  g.fillText(t('certTitle'), W / 2, 172);
  g.fillStyle = ink; g.font = `30px ${serif}`;
  g.fillText(t('certBy'), W / 2, 236);
  g.font = `bold 68px ${serif}`;
  g.fillText(name || t('certAnon'), W / 2, 328, W - 240);
  g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.moveTo(380, 352); g.lineTo(W - 380, 352); g.stroke();
  g.font = `34px ${serif}`;
  g.fillText(t('certDid', { tour: pick(tour.kids).title }), W / 2, 410, W - 240);
  g.fillText(t('certAll', { n: badgeTotal(tour) }), W / 2, 456);
  // the badges: a medal with the picture, its name and the stop where it was won, in one or two rows
  const stops = tour.stops.filter((s) => s.kids);
  const rows = stops.length > 6 ? 2 : 1;
  const perRow = Math.ceil(stops.length / rows);
  const cellW = Math.min(230, (W - 220) / perRow), rowH = 190, top = rows === 1 ? 590 : 490;
  stops.forEach((stop, k) => {
    const r = Math.floor(k / perRow), inRow = r === rows - 1 ? stops.length - perRow * r : perRow;
    const x = W / 2 + ((k % perRow) - (inRow - 1) / 2) * cellW, y = top + r * rowH;
    g.beginPath(); g.arc(x, y + 46, 44, 0, Math.PI * 2);
    g.fillStyle = '#f3e2c4'; g.fill(); g.lineWidth = 4; g.strokeStyle = accent; g.stroke();
    g.font = `50px ${emoji}`; g.textBaseline = 'middle'; g.fillStyle = ink;
    g.fillText(stop.kids.icon, x, y + 49);
    g.textBaseline = 'alphabetic';
    g.font = `bold 22px ${serif}`;
    const lines = wrap(g, pick(stop.kids).badge, cellW - 16);
    lines.forEach((l, j) => g.fillText(l, x, y + 122 + j * 26, cellW - 12));
    g.fillStyle = muted; g.font = `italic 18px ${serif}`;
    g.fillText(stationName(stop), x, y + 122 + lines.length * 26 + 4, cellW - 12);
  });
  const date = new Date().toLocaleDateString(lang === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  g.fillStyle = ink; g.font = `30px ${serif}`; g.textAlign = 'left';
  g.fillText('Coburg, ' + date, 170, 1000);
  // Hannes signs by hand (in ink, above the line) and stamps his tower seal beside it
  drawSeal(g, 840, 968, 76, t('certSeal'));
  g.strokeStyle = ink; g.lineWidth = 2;
  g.beginPath(); g.moveTo(W - 540, 1004); g.lineTo(W - 170, 1004); g.stroke();
  drawSignature(g, W - 500, 974, 1.5);
  g.fillStyle = muted; g.textAlign = 'center'; g.font = `24px ${serif}`;
  g.fillText(t('certSignSub'), W - 355, 1038);
  return c;
}

// ---------------------------------------------------------------- sharing badges and the certificate (only when the child taps it)
const tourLink = (tour) => linkFor({ kind: 'tour', id: 'tour-' + tour.id });

function badgeCanvas(tour, stop) {
  const W = 1080;
  const c = document.createElement('canvas');
  c.width = W; c.height = W;
  const g = c.getContext('2d');
  const ink = '#2b2622', accent = '#b4513a', paper = '#fbf6ec';
  const serif = 'Georgia, "Times New Roman", serif';
  g.fillStyle = paper; g.fillRect(0, 0, W, W);
  g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(36, 36, W - 72, W - 72);
  g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(58, 58, W - 116, W - 116);
  g.textAlign = 'center';
  g.fillStyle = ink; g.font = `34px ${serif}`;
  g.fillText(t('badgeOf'), W / 2, 170, W - 200);
  g.font = `bold 44px ${serif}`;
  g.fillText('„' + pick(tour.kids).title + '“', W / 2, 230, W - 200);
  g.beginPath(); g.arc(W / 2, 520, 200, 0, Math.PI * 2);
  g.fillStyle = '#f3e2c4'; g.fill(); g.lineWidth = 12; g.strokeStyle = accent; g.stroke();
  g.font = '190px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textBaseline = 'middle'; g.fillStyle = ink;
  g.fillText(stop.kids.icon, W / 2, 530);
  g.textBaseline = 'alphabetic';
  g.fillStyle = accent; g.font = `bold 72px ${serif}`;
  g.fillText(pick(stop.kids).badge, W / 2, 830, W - 200);
  g.fillStyle = '#6b6258'; g.font = `30px ${serif}`;
  g.fillText(t('certSign') + ' · Coburg', W / 2, 920, W - 200);
  return c;
}

const badgePics = new Map();
function badgeShareBtn(tour, i) {
  const stop = tour.stops[i];
  const key = `${tour.id}/${i}/${lang}`;
  if (!badgePics.has(key)) badgePics.set(key, imageFile(badgeCanvas(tour, stop), (lang === 'en' ? 'badge' : 'abzeichen') + '.png'));
  const files = canShareFiles();
  return h('button', { class: 'btn', style: 'margin-top:8px', on: { click: () => {
    track('Teilen', { wie: 'Abzeichen', was: 'tour-' + tour.id });
    sendImage(badgePics.get(key), { title: 'Coburg · ' + pick(stop.kids).badge, text: t('badgeBrag', { b: pick(stop.kids).badge }), url: tourLink(tour) });
  } } }, files ? null : ico('⬇ '), t('badgeShare') + (files ? '…' : ''));
}

let certPic = null, certTimer = 0;
function prepCert(tour, name) {
  certPic = imageFile(certCanvas(tour, name.trim()), (lang === 'en' ? 'watchman-certificate' : 'tuermer-urkunde') + '.png');
  certPic.for = name.trim();
}
function shareCert(tour, name) {
  track('Urkunde', { art: 'teilen', tour: tour.id }); // never the name
  clearTimeout(certTimer);
  if (!certPic || certPic.for !== name.trim()) prepCert(tour, name);
  sendImage(certPic, { title: t('certTitle'), text: t('certBrag', { tour: pick(tour.kids).title }), url: tourLink(tour) });
}

function downloadCert(tour, name, counted) {
  if (!counted) track('Urkunde', { art: 'laden', tour: tour.id });
  const a = document.createElement('a');
  a.href = certCanvas(tour, name.trim()).toDataURL('image/png');
  a.download = (lang === 'en' ? 'watchman-certificate' : 'tuermer-urkunde') + '.png';
  document.body.append(a); a.click(); a.remove();
}

function printCert(tour, name) {
  track('Urkunde', { art: 'drucken', tour: tour.id });
  const url = certCanvas(tour, name.trim()).toDataURL('image/png');
  const w = window.open('', '_blank');
  if (!w) return downloadCert(tour, name, true);
  w.document.write(`<!doctype html><title>${t('certTitle')}</title><style>@page{size:A4 landscape;margin:8mm}body{margin:0}img{display:block;width:100%;max-height:100vh;object-fit:contain}</style><img src="${url}">`);
  w.document.close();
  // print once the picture is there; set from here, not as onload="…" in the page, which the Content-Security-Policy blocks
  const img = w.document.querySelector('img');
  const go = () => setTimeout(() => w.print(), 50);
  if (img.complete) go(); else img.addEventListener('load', go, { once: true });
}
