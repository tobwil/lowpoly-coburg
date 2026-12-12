// The film 'Coburger Geschichte to go', 2:36: one camera flight through the model while the town grows
// from 1056 to today, ending with a night flight to the lit Veste (Tobias' voice, music by Kevin MacLeod
// under CC BY 4.0, credited below the transcript, subtitles burnt in). The short cut was dropped (Tobias,
// 12.12.); FILMS can take a second cut again, the switch then shows up by itself.
// Nothing of it loads with the page: only a small poster picture, and the film itself after a tap
// (preload="none"). Phones and other portrait screens get the 9:16 version, the rest 16:9.
// The text is there as a transcript too, for screen readers and for anyone who would rather read.
import { t, lang } from './i18n.js';
import { h } from './sheet.js';
import { track } from './analytics.js';

const DIR = import.meta.env.BASE_URL + 'video/';
// Playback: adaptive streaming (HLS) in three steps, 216p, 360p and 540p, in 4-second pieces. It starts at 360p
// right away and gets sharper when the line allows it, or drops to 216p on a slow one. Safari (iPhone, iPad,
// Mac) plays HLS itself; other browsers load hls.js (light build) only when the film is about to be played.
// Without either, the plain H.264 file plays (it is also what the share link points to).
const HLS = DIR + 'hls/v1/';
const START = '360'; // the step a film starts with
let hlsMod = null;
const loadHls = () => (hlsMod ||= import('hls.js/dist/hls.light.mjs').then((m) => m.default).catch(() => null));
const nativeHls = () => !!document.createElement('video').canPlayType('application/vnd.apple.mpegurl');
const apple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const hasMse = () => !!(window.ManagedMediaSource || window.MediaSource);
/** how this browser plays the film: 'native' HLS, 'hlsjs' or the plain 'mp4' */
function mode() {
  if (nativeHls() && (apple() || !hasMse())) return 'native';
  if (hasMse()) return 'hlsjs';
  return 'mp4';
}
// slow or metered lines get nothing in advance
const frugal = () => { const c = navigator.connection; return !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))); };
const warmed = new Set();
/** load the first seconds (360p: playlist, header and the first piece, about 200 KB) while the page is read */
function warm(f) {
  if (warmed.has(f.hls) || frugal()) return;
  warmed.add(f.hls);
  const base = f.hls.replace(/master\.m3u8$/, '');
  const get = (u) => fetch(u, { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {});
  if (mode() === 'hlsjs') loadHls();
  if (mode() === 'mp4') return;
  get(f.hls); get(base + START + '/index.m3u8'); get(base + START + '/init.mp4'); get(base + START + '/000.mp4');
}
function attach(v, f) {
  const m = mode();
  if (m === 'native') { v.src = f.hls; return Promise.resolve(); }
  const plain = () => { v.append(h('source', { src: f.src, type: 'video/mp4' })); v.load(); };
  if (m === 'mp4') { plain(); return Promise.resolve(); }
  return loadHls().then((Hls) => {
    if (!Hls || !Hls.isSupported()) { plain(); return; }
    // capLevelToPlayerSize: no 540p for a small player; maxBufferLength: load ahead only 20 s, not the whole film
    const hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 20, enableWorker: true });
    hls.on(Hls.Events.MANIFEST_PARSED, (_, d) => {
      const i = d.levels.findIndex((l) => Math.min(l.width, l.height) === Number(START));
      if (i >= 0) hls.startLevel = i;
    });
    hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) { hls.destroy(); plain(); v.play().catch(() => {}); } });
    hls.loadSource(f.hls);
    hls.attachMedia(v);
    v.addEventListener('emptied', () => { if (!v.isConnected) hls.destroy(); });
    v._hls = hls;
  });
}
export const FILMS = {
  lang: {
    dur: '2:36',
    wide: { src: DIR + 'minicoburg-geschichte-quer.mp4', hls: HLS + 'quer/master.m3u8', poster: DIR + 'geschichte-quer.webp', w: 960, h: 540 },
    tall: { src: DIR + 'minicoburg-geschichte-hoch.mp4', hls: HLS + 'hoch/master.m3u8', poster: DIR + 'geschichte-hoch.webp', w: 540, h: 960 },
    spoken: [
      'Coburg, vor fast tausend Jahren.',
      '1056 steht der Name zum ersten Mal in einer Urkunde. Ein paar Höfe an der Itz, mehr ist hier noch nicht.',
      'Auf dem Berg entsteht eine Burg, die Veste. Und unten wächst eine Stadt, mit Mauern, Toren und Kirchen.',
      '1530 kommt Martin Luther. Ein halbes Jahr wohnt er auf der Veste und arbeitet an seiner Bibel.',
      'Dann macht Herzog Johann Casimir Coburg zur Residenzstadt. Die Herzöge wohnen unten, in Schloss Ehrenburg.',
      '1632 steht Wallenstein mit seinem Heer vor der Stadt. Doch die Veste hält stand.',
      '1840 heiratet Prinz Albert aus Coburg die britische Königin Victoria. Bald sitzt die Familie auf Thronen in ganz Europa.',
      'Die alten Mauern fallen, die Eisenbahn kommt. Coburg wächst hinaus ins Tal.',
      '1919 stimmen die Coburger selbst ab: Sie wollen nicht nach Thüringen. Seitdem gehört Coburg zu Bayern.',
      'Und die Stadt wächst weiter, bis heute.',
      'Heute duftet der Marktplatz nach Bratwurst, gegrillt über Kiefernzapfen. Und im Sommer tanzt die ganze Stadt Samba.',
      'Und Coburg baut weiter: das Globe, ein runder Theaterbau aus Holz.',
      'Am Abend leuchtet die Veste über der Stadt. Fast tausend Jahre Geschichte, zum Anhören und Entdecken.',
      'MiniCoburg. Coburgs Geschichte in 3D.',
    ],
  },
};

const portrait = () => !!(window.matchMedia && window.matchMedia('(max-aspect-ratio: 4/5)').matches);
/** the file of a cut for this screen */
export const teaserFile = (cut = 'lang') => (portrait() ? FILMS[cut].tall : FILMS[cut].wide);
/** absolute link to a film, for sharing */
export const teaserUrl = (base, cut = 'lang') => new URL(teaserFile(cut).src, base || location.href).href;

/**
 * Poster with a play button (and a switch when there is more than one cut); a tap on the poster puts the
 * film in its place and starts it (with sound: the tap allows it).
 * opts.where: where it sits, for the statistics ('Startseite', 'Über'); opts.cls: extra class
 */
export function teaserBlock(opts = {}) {
  let cut = opts.cut || 'lang';
  const box = h('div', { class: 'teaser' + (portrait() ? ' tall' : '') + (opts.cls ? ' ' + opts.cls : '') });
  const stage = h('div', { class: 'tstage' });
  const spoken = h('p', { lang: 'de' });
  const tabs = {};
  const pick = h('div', { class: 'tpick', role: 'group', 'aria-label': t('tvCut') });
  const cuts = Object.keys(FILMS);
  for (const c of cuts.length > 1 ? cuts : []) {
    tabs[c] = h('button', { type: 'button', class: 'tcut', text: `${t(c === 'kurz' ? 'tvShort' : 'tvLong')} · ${FILMS[c].dur}` });
    tabs[c].addEventListener('click', () => { if (cut !== c) { cut = c; show(); track('Video-Fassung', { fassung: c, wo: opts.where || '' }); } });
    pick.append(tabs[c]);
  }
  function show() {
    const F = FILMS[cut], f = teaserFile(cut);
    for (const c in tabs) tabs[c].setAttribute('aria-pressed', String(c === cut));
    const old = stage.querySelector('video');
    if (old) old.pause();
    const play = h('button', { class: 'tplay', 'aria-label': t('tvPlay').replace('{d}', F.dur) },
      h('img', { src: f.poster, alt: '', width: String(f.w), height: String(f.h), loading: 'lazy', decoding: 'async' }),
      h('span', { class: 'tbtn', 'aria-hidden': 'true' }, h('span', { class: 'ttri' }), t('tvWatch')),
      h('span', { class: 'tdur', 'aria-hidden': 'true', text: F.dur }));
    play.addEventListener('click', () => {
      const v = h('video', { controls: true, playsinline: true, preload: 'none', poster: f.poster, width: String(f.w), height: String(f.h),
        'aria-label': t('tvLabel') });
      v.setAttribute('playsinline', '');
      // a panel that is redrawn or closed drops the element: then the film stops too
      v.addEventListener('timeupdate', () => { if (!v.isConnected) { v.pause(); if (v._hls) v._hls.destroy(); } });
      play.replaceWith(v);
      v.focus({ preventScroll: true });
      const go = () => v.play().catch(() => { /* the controls are there to start it by hand */ });
      // Safari: src is set at once, so play() still counts as part of the tap (sound allowed)
      const ready = attach(v, f);
      if (mode() !== 'hlsjs') go(); else ready.then(go);
      track('Video', { wo: opts.where || '', fassung: cut });
    });
    stage.replaceChildren(play);
    // the first seconds load as soon as the film comes into view (or right away without IntersectionObserver)
    if (window.IntersectionObserver) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); warm(f); } }, { rootMargin: '300px' });
      io.observe(play);
    } else warm(f);
    spoken.textContent = F.spoken.join(' ');
  }
  const text = h('details', { class: 'ttext' },
    h('summary', { text: t('tvText') }),
    spoken,
    lang === 'de' ? null : h('p', { class: 'muted small', text: t('tvGerman') }),
    h('p', { class: 'muted small', text: t('tvMusic') }));
  box.append(...(cuts.length > 1 ? [pick] : []), stage, text);
  show();
  return box;
}
