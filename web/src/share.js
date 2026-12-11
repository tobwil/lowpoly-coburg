// Sharing: links with a preview card (/s/<id>/, see scripts/share-pages.mjs), links to an exact camera view
// (#@x,y,z,dist,heading,pitch[,year]), pictures of the 3D view, and QR codes, e.g. for signs on site.
// Everything runs on the device: no social plugins, no counters, no tracking parameters.
import qrcode from 'qrcode-generator';
import { t, lang, pick } from './i18n.js';
import { h, ico } from './sheet.js';
import { lmName } from './places.js';
import { TODAY, EPOCHS, ERA_TEXT } from './eras.js';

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

/** the app's own address (without page, hash and query), e.g. https://coburg-lowpoly.netlify.app/ */
function root() {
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
  const s = decodeURIComponent(raw.replace(/^#/, '')).toLowerCase().trim();
  if (!s) return null;
  const view = s.match(VIEW_RE);
  if (view) {
    const [x, y, z, d, hd, p] = view.slice(1, 7).map(Number);
    return { kind: 'view', item: { x, y, z, d, h: hd, p, year: view[7] ? Number(view[7]) : TODAY } };
  }
  // getting here & parking (a dock button of its own until December 2026, now a section of the places view)
  if (ARRIVAL.has(s)) return { kind: 'arrival', item: null };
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

/** label under a picture: "Mini-Coburg", the item, and the address of the map */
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
  g.fillText(label ? 'Mini-Coburg · ' + label : 'Mini-Coburg', bar * 0.4, y, W * 0.6);
  g.font = `${Math.round(bar * 0.34)}px ui-monospace, Menlo, Consolas, monospace`;
  g.fillStyle = '#6b6258'; g.textAlign = 'right';
  g.fillText(root().host, W - bar * 0.4, y, W * 0.35);
  return c;
}

function drawQR(canvas, text, { scale = 6, caption = '' } = {}) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 4;
  const size = (n + quiet * 2) * scale;
  const capH = caption ? Math.round(scale * 9) : 0;
  canvas.width = size;
  canvas.height = size + capH;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#2b2622';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.isDark(r, c)) g.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
  }
  if (caption) {
    g.font = `bold ${Math.round(scale * 3.2)}px ui-monospace, Menlo, Consolas, monospace`;
    g.textAlign = 'center';
    g.fillText(caption, size / 2, size + capH * 0.35, size - scale * 4);
    g.font = `${Math.round(scale * 2.2)}px ui-monospace, Menlo, Consolas, monospace`;
    g.fillStyle = '#6b6258';
    g.fillText(text.replace(/^https?:\/\//, ''), size / 2, size + capH * 0.75, size - scale * 4);
  }
}

// ---------------------------------------------------------------- share sheet
const eraName = (y) => pick(ERA_TEXT[y]).title;

// what a messenger will show for the link: picture, title and a line of text (the share page's Open Graph tags)
function previewCard(app, target) {
  let title = 'Mini-Coburg', text = t('shareCardText'), img = 'start';
  const cut = (s) => { s = String(s || ''); return s.length > 120 ? s.slice(0, s.lastIndexOf(' ', 120)) + ' …' : s; };
  if (target.kind === 'lm') {
    const lm = app.landmarks.find((x) => x.id === target.id);
    const info = lm && lm.info;
    title = target.name; img = target.id;
    text = cut(info && (lang === 'en' && info.en && info.en.x ? info.en.x : info.x)) || text;
  } else if (target.kind === 'tour') {
    const tour = app.tours.find((x) => 'tour-' + x.id === target.id);
    title = target.name; img = target.id; text = cut(tour && pick(tour).intro) || text;
  } else if (target.kind === 'time') {
    const y = Number(target.id.slice(5));
    title = target.name; img = target.id; text = cut(pick(ERA_TEXT[y]).lead);
  } else if (target.kind === 'poi') {
    title = target.name;
  }
  const src = new URL(`og/${img}.jpg`, root()).toString();
  return h('div', { class: 'ogcard', 'aria-label': t('sharePreview') },
    h('img', { src, alt: '', loading: 'lazy' }),
    h('div', { class: 'ogtext' },
      h('b', { text: title }),
      h('span', { class: 'small', text }),
      h('span', { class: 'small muted', text: root().host })));
}

export function shareView(app, initial) {
  // what the camera shows right now, taken before the sheet slides in
  const here = { kind: 'view', id: 'view', name: t('shareView'), v: app.currentView() };
  const shot = app.snapshot ? app.snapshot() : null;
  let pic = null;
  let target = initial || here;
  let qrOpen = false;
  return {
    key: 'share',
    title: () => t('shareTitle'),
    render(body) {
      const url = linkFor(target);
      const label = target.kind === 'start' || target.kind === 'view' ? '' : target.name;
      // target picker: this view, the start view, the current item, every landmark, tour and era
      const sel = h('select', { class: 'sel', id: 'shareTarget' });
      const opt = (tg, text) => {
        const o = h('option', { value: JSON.stringify({ kind: tg.kind, id: tg.id }), text });
        if (tg.kind === target.kind && tg.id === target.id) o.selected = true;
        return o;
      };
      sel.append(opt(here, t('shareView')), opt({ kind: 'start' }, t('shareStart')));
      if (target.kind === 'poi') sel.append(opt(target, target.name));
      const gl = h('optgroup', { label: t('landmarks') });
      for (const lm of [...app.landmarks].sort((a, b) => lmName(a).localeCompare(lmName(b)))) gl.append(opt({ kind: 'lm', id: lm.id }, lmName(lm)));
      const gt = h('optgroup', { label: t('tours') });
      for (const tour of app.tours) gt.append(opt({ kind: 'tour', id: 'tour-' + tour.id }, pick(tour).title));
      const ge = h('optgroup', { label: t('shareEras') });
      for (const y of EPOCHS) if (y !== TODAY) ge.append(opt({ kind: 'time', id: 'zeit-' + y }, eraName(y)));
      sel.append(gl, gt, ge);
      sel.addEventListener('change', () => {
        const v = JSON.parse(sel.value);
        if (v.kind === 'view') target = here;
        else if (v.kind === 'start') target = { kind: 'start', name: t('shareStart') };
        else if (v.kind === 'lm') { const lm = app.landmarks.find((x) => x.id === v.id); target = { kind: 'lm', id: lm.id, name: lmName(lm) }; }
        else if (v.kind === 'tour') { const tour = app.tours.find((x) => 'tour-' + x.id === v.id); target = { kind: 'tour', id: v.id, name: pick(tour).title }; }
        else if (v.kind === 'time') target = { kind: 'time', id: v.id, name: eraName(Number(v.id.slice(5))) };
        else if (v.kind === 'poi') target = initial;
        app.sheet.render();
      });

      // 1) send to friends: messengers and social networks show the preview card of the link
      const files = canShareFiles();
      const card = previewCard(app, target);
      const copyBtn = h('button', { class: 'btn' + (navigator.share ? '' : ' primary'), text: t('copy') });
      copyBtn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(url); } catch { qr.open = true; input.focus(); input.select(); return; } // no clipboard: show the link to copy by hand
        copyBtn.textContent = t('copied');
        setTimeout(() => { copyBtn.textContent = t('copy'); }, 1600);
      });
      const send = navigator.share ? h('button', {
        class: 'btn primary', text: t('shareSend'),
        on: { click: () => navigator.share({ title: label ? 'Mini-Coburg · ' + label : 'Mini-Coburg', url }).catch(() => {}) },
      }) : null;
      const sec1 = h('div', { class: 'sec' }, h('label', { for: 'shareTarget', class: 'muted', style: 'display:block;margin-bottom:4px', text: t('shareWhat') }), sel);
      const sec2 = h('div', { class: 'sec' },
        h('h3', { text: '💬 ' + t('shareFriends') }),
        h('p', { class: 'muted small', style: 'margin:0 0 8px', text: t('shareFriendsHint') }),
        h('div', { class: 'actions', style: 'margin-bottom:10px' }, send, copyBtn),
        h('p', { class: 'muted small', style: 'margin:0 0 4px', text: t('shareCardIs') }),
        card);
      body.append(sec1, sec2);

      // 2) a picture of the view the sheet was opened on
      if (shot) {
        if (!pic) pic = imageFile(captionBar(shot, ''), 'minicoburg.png');
        const thumb = h('img', { class: 'shot', alt: t('sharePic') });
        pic.ready.then((f) => { if (f) { thumb.src = URL.createObjectURL(f); thumb.onload = () => URL.revokeObjectURL(thumb.src); } });
        body.append(h('div', { class: 'sec' },
          h('h3', { text: '📷 ' + t('sharePic') }),
          h('p', { class: 'muted small', style: 'margin:0 0 6px', text: t('sharePicHint') }),
          thumb,
          h('div', { class: 'actions', style: 'margin-top:8px' }, h('button', {
            class: 'btn',
            on: { click: () => sendImage(pic, { title: 'Mini-Coburg', url: linkFor(here) }) },
          }, files ? null : ico('⬇ '), t(files ? 'picShare' : 'picSave')))));
      }

      // 3) on site: QR code and plain link for signs, posters and flyers (folded away, it is the rarer case)
      const input = h('input', { type: 'text', readonly: true, value: url, 'aria-label': 'URL' });
      input.addEventListener('focus', () => input.select());
      const canvas = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR ' + url });
      drawQR(canvas, url, { scale: 4 });
      const dl = h('button', { class: 'btn' }, ico('⬇ '), t('qrDownload'));
      dl.addEventListener('click', () => {
        const big = document.createElement('canvas');
        drawQR(big, url, { scale: 16, caption: label ? 'Mini-Coburg · ' + label : 'Mini-Coburg' });
        const a = document.createElement('a');
        a.download = `coburg-qr-${target.kind === 'view' ? 'ansicht' : hashFor(target) || 'start'}.png`;
        a.href = big.toDataURL('image/png');
        document.body.append(a);
        a.click();
        a.remove();
      });
      const qr = h('details', { class: 'sec qrsec' },
        h('summary', { text: '🪧 ' + t('shareSigns') }),
        h('p', { class: 'muted small', style: 'margin:6px 0', text: t('qrHint') }),
        h('div', { class: 'sharebox' }, input), canvas, dl);
      qr.open = qrOpen;
      qr.addEventListener('toggle', () => { qrOpen = qr.open; });
      body.append(qr, h('p', { class: 'muted small', style: 'margin:8px 12px' , text: t('shareNote') }));
    },
  };
}
