// The share sheet: send a link to friends (with its preview card), a picture of the view and a QR code
// for signs. Loaded on first use (see main.js), so the QR library is not part of the start bundle.
import qrcode from 'qrcode-generator';
import { t, lang, pick } from './i18n.js';
import { h, ico } from './sheet.js';
import { track } from './analytics.js';
import { lmName } from './places.js';
import { TODAY, EPOCHS, ERA_TEXT } from './eras.js';
import { teaserUrl } from './teaser.js';
import { root, hashFor, linkFor, imageFile, canShareFiles, sendImage, captionBar } from './share.js';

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
  let title = 'MiniCoburg', text = t('shareCardText'), img = 'start';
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
      const was = target.kind === 'view' || target.kind === 'start' ? target.kind : target.id; // which target, never the camera position
      copyBtn.addEventListener('click', async () => {
        track('Teilen', { wie: 'Link kopiert', was });
        try { await navigator.clipboard.writeText(url); } catch { qr.open = true; input.focus(); input.select(); return; } // no clipboard: show the link to copy by hand
        copyBtn.textContent = t('copied');
        setTimeout(() => { copyBtn.textContent = t('copy'); }, 1600);
      });
      const send = navigator.share ? h('button', {
        class: 'btn primary', text: t('shareSend'),
        on: { click: () => { track('Teilen', { wie: 'Senden', was }); navigator.share({ title: label ? 'MiniCoburg · ' + label : 'MiniCoburg', url }).catch(() => {}); } },
      }) : null;
      const sec1 = h('div', { class: 'sec' }, h('label', { for: 'shareTarget', class: 'muted', style: 'display:block;margin-bottom:4px', text: t('shareWhat') }), sel);
      const sec2 = h('div', { class: 'sec' },
        h('h3', null, ico('💬'), ' ' + t('shareFriends')),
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
          h('h3', null, ico('📷'), ' ' + t('sharePic')),
          h('p', { class: 'muted small', style: 'margin:0 0 6px', text: t('sharePicHint') }),
          thumb,
          h('div', { class: 'actions', style: 'margin-top:8px' }, h('button', {
            class: 'btn',
            on: { click: () => { track('Teilen', { wie: 'Bild', was: 'view' }); sendImage(pic, { title: 'MiniCoburg', url: linkFor(here) }); } },
          }, files ? null : ico('⬇ '), t(files ? 'picShare' : 'picSave')))));
      }

      // the teaser film: the link to the file itself, so messengers show it as a video
      const film = teaserUrl(root().href);
      const filmCopy = h('button', { class: 'btn', text: t('copy') });
      filmCopy.addEventListener('click', async () => {
        track('Teilen', { wie: 'Link kopiert', was: 'video' });
        try { await navigator.clipboard.writeText(film); filmCopy.textContent = t('copied'); setTimeout(() => { filmCopy.textContent = t('copy'); }, 1600); } catch { const i = h('input', { type: 'text', readonly: true, value: film, 'aria-label': 'URL' }); filmCopy.replaceWith(i); i.focus(); i.select(); }
      });
      body.append(h('div', { class: 'sec' },
        h('h3', null, ico('🎬'), ' ' + t('tvShare')),
        h('p', { class: 'muted small', style: 'margin:0 0 8px', text: t('tvShareHint') }),
        h('div', { class: 'actions' },
          navigator.share ? h('button', { class: 'btn', text: t('tvSend'), on: { click: () => { track('Teilen', { wie: 'Senden', was: 'video' }); navigator.share({ title: 'MiniCoburg', url: film }).catch(() => {}); } } }) : null,
          filmCopy)));

      // 3) on site: QR code and plain link for signs, posters and flyers (folded away, it is the rarer case)
      const input = h('input', { type: 'text', readonly: true, value: url, 'aria-label': 'URL' });
      input.addEventListener('focus', () => input.select());
      const canvas = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR ' + url });
      drawQR(canvas, url, { scale: 4 });
      const dl = h('button', { class: 'btn' }, ico('⬇ '), t('qrDownload'));
      dl.addEventListener('click', () => {
        track('Teilen', { wie: 'QR-Code', was });
        const big = document.createElement('canvas');
        drawQR(big, url, { scale: 16, caption: label ? 'MiniCoburg · ' + label : 'MiniCoburg' });
        const a = document.createElement('a');
        a.download = `coburg-qr-${target.kind === 'view' ? 'ansicht' : hashFor(target) || 'start'}.png`;
        a.href = big.toDataURL('image/png');
        document.body.append(a);
        a.click();
        a.remove();
      });
      const qr = h('details', { class: 'sec qrsec' },
        h('summary', null, ico('🪧'), ' ' + t('shareSigns')),
        h('p', { class: 'muted small', style: 'margin:6px 0', text: t('qrHint') }),
        h('div', { class: 'sharebox' }, input), canvas, dl);
      qr.open = qrOpen;
      qr.addEventListener('toggle', () => { qrOpen = qr.open; });
      body.append(qr, h('p', { class: 'muted small', style: 'margin:8px 12px' , text: t('shareNote') }));
    },
  };
}
