// Shareable links (#schloss-ehrenburg, #poi-..., #tour-luther) and QR codes, e.g. for signs on site.
import qrcode from 'qrcode-generator';
import { t, lang, pick } from './i18n.js';
import { h } from './sheet.js';
import { lmName } from './places.js';

export function hashFor(target) {
  if (!target || target.kind === 'start') return '';
  if (target.kind === 'poi') return 'poi-' + target.id;
  return target.id; // landmarks and tours ("tour-luther")
}

export function linkFor(target) {
  const u = new URL(location.href);
  u.hash = hashFor(target);
  u.search = '';
  if (lang === 'en') u.searchParams.set('lang', 'en');
  return u.toString();
}

/** Resolve a location hash to { kind, item }; accepts short forms such as #ehrenburg or #veste */
export function resolveHash(app, raw) {
  const s = decodeURIComponent(raw.replace(/^#/, '')).toLowerCase().trim();
  if (!s) return null;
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

export function shareView(app, initial) {
  let target = initial || { kind: 'start', name: t('shareStart') };
  return {
    key: 'share',
    title: () => t('shareTitle'),
    render(body) {
      const url = linkFor(target);
      // target picker: start view, the current item, every landmark and tour
      const sel = h('select', { class: 'sel', id: 'shareTarget' });
      const opt = (tg, label) => {
        const o = h('option', { value: JSON.stringify({ kind: tg.kind, id: tg.id }), text: label });
        if (tg.kind === target.kind && tg.id === target.id) o.selected = true;
        return o;
      };
      sel.append(opt({ kind: 'start' }, t('shareStart')));
      if (target.kind === 'poi' || target.kind === 'time') sel.append(opt(target, target.name));
      const gl = h('optgroup', { label: t('landmarks') });
      for (const lm of [...app.landmarks].sort((a, b) => lmName(a).localeCompare(lmName(b)))) gl.append(opt({ kind: 'lm', id: lm.id }, lmName(lm)));
      const gt = h('optgroup', { label: t('tours') });
      for (const tour of app.tours) gt.append(opt({ kind: 'tour', id: 'tour-' + tour.id }, pick(tour).title));
      sel.append(gl, gt);
      sel.addEventListener('change', () => {
        const v = JSON.parse(sel.value);
        if (v.kind === 'start') target = { kind: 'start', name: t('shareStart') };
        else if (v.kind === 'lm') { const lm = app.landmarks.find((x) => x.id === v.id); target = { kind: 'lm', id: lm.id, name: lmName(lm) }; }
        else if (v.kind === 'tour') { const tour = app.tours.find((x) => 'tour-' + x.id === v.id); target = { kind: 'tour', id: v.id, name: pick(tour).title }; }
        app.sheet.render();
      });

      const input = h('input', { type: 'text', readonly: true, value: url, 'aria-label': 'URL' });
      input.addEventListener('focus', () => input.select());
      const copyBtn = h('button', { class: 'btn primary', text: t('copy') });
      copyBtn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(url); } catch { input.select(); document.execCommand?.('copy'); }
        copyBtn.textContent = t('copied');
        setTimeout(() => { copyBtn.textContent = t('copy'); }, 1600);
      });
      const row = h('div', { class: 'sharebox' }, input, copyBtn);
      const sec1 = h('div', { class: 'sec' }, h('label', { for: 'shareTarget', class: 'muted', style: 'display:block;margin-bottom:4px', text: t('shareWhat') }), sel);
      const sec2 = h('div', { class: 'sec' }, row);
      if (navigator.share) {
        sec2.append(h('div', { class: 'actions', style: 'margin-top:8px' }, h('button', {
          class: 'btn', text: t('shareNative'),
          on: { click: () => navigator.share({ title: 'Coburg · ' + (target.name || 'Low Poly'), url }).catch(() => {}) },
        })));
      }
      const canvas = h('canvas', { class: 'qr', role: 'img', 'aria-label': 'QR ' + url });
      drawQR(canvas, url, { scale: 4 });
      const dl = h('button', { class: 'btn', text: '⬇ ' + t('qrDownload') });
      dl.addEventListener('click', () => {
        const big = document.createElement('canvas');
        drawQR(big, url, { scale: 16, caption: 'Coburg · ' + (target.kind === 'start' ? 'Low Poly' : target.name) });
        const a = document.createElement('a');
        a.download = `coburg-qr-${hashFor(target) || 'start'}.png`;
        a.href = big.toDataURL('image/png');
        document.body.append(a);
        a.click();
        a.remove();
      });
      const sec3 = h('div', { class: 'sec' }, h('p', { class: 'muted small', style: 'margin:0', text: t('qrHint') }), canvas, dl);
      body.append(sec1, sec2, sec3);
    },
  };
}
