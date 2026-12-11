// The one-minute teaser film '500 Jahre in einer Minute' (a camera flight through the model from 1530 to today,
// Tobias' voice, music by Kevin MacLeod under CC BY 4.0, credited below the transcript, subtitles burnt in).
// Nothing of it loads with the page: only a small poster picture, and the film itself after a tap
// (preload="none"). Phones and other portrait screens get the 9:16 version, the rest 16:9.
// The text is there as a transcript too, for screen readers and for anyone who would rather read.
import { t, lang } from './i18n.js';
import { h } from './sheet.js';
import { track } from './analytics.js';

const DIR = import.meta.env.BASE_URL + 'video/';
export const TEASER = {
  wide: { src: DIR + 'minicoburg-teaser-quer.mp4', poster: DIR + 'teaser-quer.webp', w: 1280, h: 720 },
  tall: { src: DIR + 'minicoburg-teaser-hoch.mp4', poster: DIR + 'teaser-hoch.webp', w: 720, h: 1280 },
};
// what the voice says (German; the film is German only)
const SPOKEN = [
  'Coburg, 1530. Oben auf der Veste lebt ein halbes Jahr lang Martin Luther.',
  'Dann wird Coburg Residenzstadt, und die Stadt wächst.',
  'Von hier aus heiratet Coburgs Herzogsfamilie in halb Europas Königshäuser. Prinz Albert steht bis heute auf dem Marktplatz.',
  'Und Coburg baut weiter: das Globe, ein Theater aus Holz, eröffnet 2023.',
  'Am Abend gehen die Lichter an.',
  'Hör dir die Geschichte der Stadt an. Und für Kinder gibt es eigene Touren mit Rätseln.',
  'MiniCoburg. 500 Jahre Coburg in 3D.',
];

const portrait = () => !!(window.matchMedia && window.matchMedia('(max-aspect-ratio: 4/5)').matches);
/** the version for this screen */
export const teaserFile = () => (portrait() ? TEASER.tall : TEASER.wide);
/** absolute link to the film, for sharing */
export const teaserUrl = (base) => new URL(teaserFile().src, base || location.href).href;

/**
 * Poster with a play button; a tap puts the film in its place and starts it (with sound: the tap allows it).
 * opts.where: where it sits, for the statistics ('Startseite', 'Über'); opts.cls: extra class
 */
export function teaserBlock(opts = {}) {
  const f = teaserFile();
  const box = h('div', { class: 'teaser' + (f === TEASER.tall ? ' tall' : '') + (opts.cls ? ' ' + opts.cls : '') });
  const play = h('button', { class: 'tplay', 'aria-label': t('tvPlay') },
    h('img', { src: f.poster, alt: '', width: String(f.w), height: String(f.h), loading: 'lazy', decoding: 'async' }),
    h('span', { class: 'tbtn', 'aria-hidden': 'true' }, h('span', { class: 'ttri' }), t('tvWatch')),
    h('span', { class: 'tdur', 'aria-hidden': 'true', text: '1:00' }));
  play.addEventListener('click', () => {
    const v = h('video', { controls: true, playsinline: true, preload: 'none', poster: f.poster, width: String(f.w), height: String(f.h),
      'aria-label': t('tvLabel') });
    v.setAttribute('playsinline', '');
    v.append(h('source', { src: f.src, type: 'video/mp4' }));
    // a panel that is redrawn or closed drops the element: then the film stops too
    v.addEventListener('timeupdate', () => { if (!v.isConnected) v.pause(); });
    play.replaceWith(v);
    v.focus({ preventScroll: true });
    v.play().catch(() => { /* the controls are there to start it by hand */ });
    track('Video', { wo: opts.where || '' });
  });
  const text = h('details', { class: 'ttext' },
    h('summary', { text: t('tvText') }),
    h('p', { lang: 'de', text: SPOKEN.join(' ') }),
    lang === 'de' ? null : h('p', { class: 'muted small', text: t('tvGerman') }),
    h('p', { class: 'muted small', text: t('tvMusic') }));
  box.append(play, text);
  return box;
}
