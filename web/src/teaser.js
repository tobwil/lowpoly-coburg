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
// Each film exists three times, all 540p: AV1 (smallest), HEVC (Apple devices without AV1) and H.264,
// which every browser plays and which the share link points to. The browser takes the first it can play.
const CODECS = [
  ['.av1.mp4', 'video/mp4; codecs="av01.0.04M.08, mp4a.40.2"'],
  ['.hevc.mp4', 'video/mp4; codecs="hvc1.1.6.L90.B0, mp4a.40.2"'],
  ['.mp4', 'video/mp4'],
];
export const FILMS = {
  lang: {
    dur: '2:36',
    wide: { src: DIR + 'minicoburg-geschichte-quer.mp4', poster: DIR + 'geschichte-quer.webp', w: 960, h: 540 },
    tall: { src: DIR + 'minicoburg-geschichte-hoch.mp4', poster: DIR + 'geschichte-hoch.webp', w: 540, h: 960 },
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
      for (const [ext, type] of CODECS) v.append(h('source', { src: f.src.replace(/\.mp4$/, ext), type }));
      // a panel that is redrawn or closed drops the element: then the film stops too
      v.addEventListener('timeupdate', () => { if (!v.isConnected) v.pause(); });
      play.replaceWith(v);
      v.focus({ preventScroll: true });
      v.play().catch(() => { /* the controls are there to start it by hand */ });
      track('Video', { wo: opts.where || '', fassung: cut });
    });
    stage.replaceChildren(play);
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
