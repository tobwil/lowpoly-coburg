// The film 'Coburger Geschichte to go' in two cuts: a one-minute short (also for social media) and the long
// version of about 3½ minutes (a camera flight through the model from 1056 to today, St. Mauritius on the
// Rathaus gable welcomes and says goodbye; Tobias' voice, music by Kevin MacLeod under CC BY 4.0, credited
// below the transcript, subtitles burnt in).
// Nothing of it loads with the page: only a small poster picture, and the film itself after a tap
// (preload="none"). Phones and other portrait screens get the 9:16 version, the rest 16:9.
// The text is there as a transcript too, for screen readers and for anyone who would rather read.
import { t, lang } from './i18n.js';
import { h } from './sheet.js';
import { track } from './analytics.js';

const DIR = import.meta.env.BASE_URL + 'video/';
export const FILMS = {
  kurz: {
    dur: '1:00',
    wide: { src: DIR + 'minicoburg-teaser-quer.mp4', poster: DIR + 'teaser-quer.webp', w: 1280, h: 720 },
    tall: { src: DIR + 'minicoburg-teaser-hoch.mp4', poster: DIR + 'teaser-hoch.webp', w: 720, h: 1280 },
    // what the voice says (German; the film is German only)
    spoken: [
      'Das ist Mauritius, Coburgs Schutzpatron. Er hat hier viel erlebt.',
      '1530 wohnt Martin Luther ein halbes Jahr auf der Veste.',
      '1632 scheitert Wallenstein an ihren Mauern.',
      'Die Herzöge machen Coburg zur Residenzstadt. Prinz Albert heiratet Queen Victoria.',
      'Seit 1920 ist Coburg bayerisch.',
      'Dazu Bratwurst über Kiefernzapfen, Samba und das neue Globe.',
      'Und Mauritius wacht über allem.',
      'MiniCoburg. Coburgs Geschichte in 3D.',
    ],
  },
  lang: {
    dur: '3:28',
    wide: { src: DIR + 'minicoburg-geschichte-quer.mp4', poster: DIR + 'geschichte-quer.webp', w: 1280, h: 720 },
    tall: { src: DIR + 'minicoburg-geschichte-hoch.mp4', poster: DIR + 'geschichte-hoch.webp', w: 720, h: 1280 },
    spoken: [
      'Darf ich vorstellen: Mauritius. Der Legende nach war er ein römischer Offizier aus Ägypten. Seit über 600 Jahren ist er Coburgs Schutzpatron, und seit 1752 steht er hier oben auf dem Rathaus. Komm mit auf eine Reise durch fast tausend Jahre Coburg.',
      '1056 wird Coburg zum ersten Mal in einer Urkunde genannt. Die polnische Königin Richeza schenkt ihren Besitz hier dem Erzbischof von Köln. Auf dem Berg darüber wächst eine Burg: die Veste. Sie wird eine der größten Burgen Deutschlands.',
      '1530 zieht Martin Luther auf die Veste. Er steht unter Reichsacht, zum Reichstag nach Augsburg darf er nicht. Also bleibt er ein halbes Jahr hier oben, schreibt Briefe und Predigten und arbeitet an seiner Bibel.',
      'Ab 1586 regiert Herzog Johann Casimir. Er macht Coburg zur Residenzstadt, mit Gymnasium, Zeughaus und Kanzlei. Die Herzöge wohnen unten am Schlossplatz, in Schloss Ehrenburg. Und die Stadt wächst.',
      '1632, mitten im Dreißigjährigen Krieg: Wallenstein steht mit seinem Heer vor Coburg. Die Stadt wird besetzt und geplündert. Doch die Veste hält stand. Wallenstein zieht ab, ohne sie erobert zu haben.',
      '1819 kommt Prinz Albert bei Coburg zur Welt. 1840 heiratet er die britische Königin Victoria. Die Familie stellt bald Könige in Belgien, Portugal und Bulgarien. Und das britische Königshaus heißt bis 1917 Sachsen-Coburg und Gotha. Auf dem Marktplatz steht Albert bis heute. Victoria hat sein Denkmal 1865 selbst enthüllt.',
      '1919 stimmen die Coburger selbst ab: zu Thüringen oder zu Bayern? Fast neun von zehn sagen Nein zu Thüringen. Seit 1920 ist Coburg bayerisch.',
      'Und was isst man in Coburg? Bratwurst, schon 1498 erwähnt und gegrillt über Kiefernzapfen. Wie lang sie sein muss, zeigt der Legende nach Mauritius mit seinem Stab. Darum nennen ihn die Coburger auch das Bratwurstmännle. Und im Sommer tanzt die Stadt Samba, beim größten Sambafestival außerhalb Brasiliens.',
      'Und Coburg baut weiter: 2023 eröffnet das Globe, ein runder Theaterbau aus Holz.',
      'Am Abend gehen die Lichter an, in der Altstadt und oben auf der Veste. Und Mauritius? Der wacht weiter über seine Stadt.',
      'Entdecke Coburg selbst, mit Audio-Touren und Rätseln für Kinder. MiniCoburg. Coburgs Geschichte in 3D.',
    ],
  },
};

const portrait = () => !!(window.matchMedia && window.matchMedia('(max-aspect-ratio: 4/5)').matches);
/** the file of a cut for this screen */
export const teaserFile = (cut = 'kurz') => (portrait() ? FILMS[cut].tall : FILMS[cut].wide);
/** absolute link to a film, for sharing */
export const teaserUrl = (base, cut = 'kurz') => new URL(teaserFile(cut).src, base || location.href).href;

/**
 * Poster with a play button and a switch between the short and the long cut; a tap on the poster puts the
 * film in its place and starts it (with sound: the tap allows it).
 * opts.where: where it sits, for the statistics ('Startseite', 'Über'); opts.cls: extra class
 */
export function teaserBlock(opts = {}) {
  let cut = opts.cut || 'kurz';
  const box = h('div', { class: 'teaser' + (portrait() ? ' tall' : '') + (opts.cls ? ' ' + opts.cls : '') });
  const stage = h('div', { class: 'tstage' });
  const spoken = h('p', { lang: 'de' });
  const tabs = {};
  const pick = h('div', { class: 'tpick', role: 'group', 'aria-label': t('tvCut') });
  for (const c of ['kurz', 'lang']) {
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
      v.append(h('source', { src: f.src, type: 'video/mp4' }));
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
  box.append(pick, stage, text);
  show();
  return box;
}
