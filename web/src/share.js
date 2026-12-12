// Sharing: links with a preview card (/s/<id>/, see scripts/share-pages.mjs), links to an exact camera view
// (#@x,y,z,dist,heading,pitch[,year]), pictures of the 3D view, and QR codes, e.g. for signs on site.
// The share sheet with the QR codes is in share-sheet.js and loads only when it is opened.
// Everything runs on the device: no social plugins, no counters, no tracking parameters.
import { lang } from './i18n.js';
import { TODAY } from './eras.js';

export function hashFor(target) {
  if (!target || target.kind === 'start') return '';
  if (target.kind === 'poi') return 'poi-' + target.id;
  if (target.kind === 'view') {
    const v = target.v;
    const n = [v.x, v.y, v.z, v.d, v.h, v.p].map((x) => Math.round(x));
    if (v.year && v.year !== TODAY) n.push(v.year);
    return '@' + n.join(',');
  }
  return target.id; // landmarks, tours ("tour-luther") and eras ("zeit-1530")
}

/** the app's own address (without page, hash and query), e.g. https://minicoburg.de/ */
export function root() {
  const u = new URL('./', location.href);
  u.hash = ''; u.search = '';
  return u;
}

/**
 * The link to hand out. Items with a share page get /s/<id>/ (English: /s/<id>/en/): messengers and
 * social networks only see the part before the #, so this is what gives each link its own title and
 * picture. The page forwards to /#<id> at once. Start and camera views link straight to the map.
 */
export function linkFor(target) {
  const u = root();
  const hash = hashFor(target);
  if (hash && target.kind !== 'view') {
    u.pathname += `s/${encodeURIComponent(hash)}/` + (lang === 'en' ? 'en/' : '');
    return u.toString();
  }
  if (lang === 'en') u.searchParams.set('lang', 'en');
  u.hash = hash;
  return u.toString();
}

const NUM = '(-?\\d+(?:\\.\\d+)?)';
const VIEW_RE = new RegExp(`^@${Array(6).fill(NUM).join(',')}(?:,(\\d{4}))?$`);

const ARRIVAL = new Set(['anreise', 'arrival', 'getting-here', 'gettinghere', 'anreise-parken', 'parken', 'parking']);

/** Resolve a location hash to { kind, item }; accepts short forms such as #ehrenburg or #veste */
export function resolveHash(app, raw) {
  let s;
  try { s = decodeURIComponent(raw.replace(/^#/, '')).toLowerCase().trim(); } catch { return null; } // a broken link such as #%
  if (!s) return null;
  const view = s.match(VIEW_RE);
  if (view) {
    const [x, y, z, d, hd, p] = view.slice(1, 7).map(Number);
    return { kind: 'view', item: { x, y, z, d, h: hd, p, year: view[7] ? Number(view[7]) : TODAY } };
  }
  // getting here & parking (a dock button of its own until December 2026, now a section of the places view)
  if (ARRIVAL.has(s)) return { kind: 'arrival', item: null };
  // the solution word of the printed riddle map (link printed on the paper and on /raetselkarte/)
  if (s === 'loesungswort' || s === 'lösungswort' || s === 'solution') return { kind: 'paper', item: null };
  const era = s.match(/^(?:zeit|time)-(\d{4})$/);
  if (era) return { kind: 'time', item: Number(era[1]) };
  if (s.startsWith('tour-')) {
    const tour = app.tours.find((x) => 'tour-' + x.id === s);
    return tour ? { kind: 'tour', item: tour } : null;
  }
  if (s.startsWith('poi-')) {
    const p = app.pois.find((x) => 'poi-' + x.id === s);
    return p ? { kind: 'poi', item: p } : null;
  }
  const lms = app.landmarks;
  const lm = lms.find((x) => x.id === s)
    || lms.find((x) => x.id.endsWith('-' + s) || x.id.startsWith(s + '-'))
    || lms.find((x) => x.id.includes(s));
  if (lm) return { kind: 'lm', item: lm };
  const p = app.pois.find((x) => x.id === s);
  return p ? { kind: 'poi', item: p } : null;
}

// ---------------------------------------------------------------- pictures
// Safari only opens the share menu straight from a tap, so the PNG is made beforehand.
export function imageFile(canvas, name) {
  const img = { file: null, name };
  img.ready = new Promise((res) => canvas.toBlob((b) => {
    img.file = b ? new File([b], name, { type: 'image/png' }) : null;
    res(img.file);
  }, 'image/png'));
  return img;
}

let probe = null;
/** can this browser hand a picture to other apps (mostly phones)? */
export function canShareFiles() {
  try {
    probe = probe || new File([new Uint8Array(1)], 'x.png', { type: 'image/png' });
    return !!(navigator.canShare && navigator.canShare({ files: [probe] }));
  } catch { return false; }
}

function download(file) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(file);
  a.href = url; a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** share the picture through the device's share menu, or save it where that is not possible */
export function sendImage(img, { title, text, url } = {}) {
  const f = img.file;
  if (f && canShareFiles()) {
    navigator.share({ files: [f], title, text: [text, url].filter(Boolean).join(' ') }).catch((e) => {
      if (e && e.name !== 'AbortError') download(f);
    });
  } else if (f) download(f);
  else img.ready.then((x) => x && download(x));
}

/** label under a picture: "MiniCoburg", the item, and the address of the map */
export function captionBar(src, label) {
  const W = src.width;
  const bar = Math.round(Math.max(44, W * 0.045));
  const c = document.createElement('canvas');
  c.width = W; c.height = src.height + bar;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0);
  g.fillStyle = '#fbf6ec'; g.fillRect(0, src.height, W, bar);
  g.fillStyle = '#2b2622'; g.fillRect(0, src.height, W, Math.max(2, bar * 0.06));
  g.textBaseline = 'middle';
  const y = src.height + bar * 0.53;
  g.font = `bold ${Math.round(bar * 0.42)}px ui-monospace, Menlo, Consolas, monospace`;
  g.textAlign = 'left';
  g.fillText(label ? 'MiniCoburg · ' + label : 'MiniCoburg', bar * 0.4, y, W * 0.6);
  g.font = `${Math.round(bar * 0.34)}px ui-monospace, Menlo, Consolas, monospace`;
  g.fillStyle = '#6b6258'; g.textAlign = 'right';
  g.fillText(root().host, W - bar * 0.4, y, W * 0.35);
  return c;
}
