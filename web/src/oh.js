// Small reader for OpenStreetMap opening_hours: enough for the common forms
// ("Mo-Fr 09:00-17:00; Sa 10:00-14:00", "Apr-Sep: Tu-Su 09:00-18:00", "Mar-Oct,Dec Sa 10:00-14:00", "24/7").
// Rules with specific dates or holidays are skipped when deciding "open now"; unknown syntax gives null.
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function expand(list, names) {
  const out = new Set();
  for (const part of list.split(',')) {
    const [a, b] = part.split('-');
    const i = names.indexOf(a);
    const j = b === undefined ? i : names.indexOf(b);
    if (i < 0 || j < 0) return null;
    for (let k = i; ; k = (k + 1) % names.length) {
      out.add(k);
      if (k === j) break;
    }
  }
  return out;
}

function parseRule(rule) {
  let r = rule.trim();
  if (!r) return { skip: true };
  if (r === '24/7') return { months: null, days: null, spans: [[0, 1440]] };
  let months = null;
  const mm = r.match(/^((?:[A-Z][a-z]{2}(?:-[A-Z][a-z]{2})?,?)+):?\s+(?=[A-Z][a-z]|\d|off|closed)/);
  if (mm && mm[1].split(/[,-]/).every((m) => MONTHS.includes(m))) {
    months = expand(mm[1].replace(/,$/, ''), MONTHS);
    r = r.slice(mm[0].length).trim();
  }
  if (/^\d{1,2}(?!\d*:)/.test(r) || /^(PH|SH)\b/.test(r)) return { skip: true }; // dates and holidays
  r = r.replace(/,(PH|SH)\b|\b(PH|SH),/g, '');
  let days = null;
  const dm = r.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?:,(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)\b\s*/);
  if (dm) {
    days = expand(dm[1], DAYS);
    r = r.slice(dm[0].length).trim();
  }
  if (r === 'off' || r === 'closed') return { months, days, spans: [] };
  const spans = [];
  for (const s of r.split(',')) {
    const m = s.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    spans.push([+m[1] * 60 + +m[2], +m[3] * 60 + +m[4]]);
  }
  if (!spans.length) return null;
  return { months, days, spans };
}

// date: wall-clock time in Coburg given as a Date whose UTC fields carry local time
export function isOpen(oh, local) {
  if (!oh) return null;
  const rules = [];
  for (const part of oh.replace(/"[^"]*"/g, '').split(';')) {
    const r = parseRule(part);
    if (r === null) return null;
    if (!r.skip) rules.push(r);
  }
  if (!rules.length) return null;
  const dow = local.getUTCDay();
  const month = local.getUTCMonth();
  const min = local.getUTCHours() * 60 + local.getUTCMinutes();
  const yday = (dow + 6) % 7;
  let today = null, fromYesterday = false;
  for (const r of rules) {
    if (r.months && !r.months.has(month)) continue;
    if (!r.days || r.days.has(dow)) today = r.spans; // later rules replace earlier ones
    if (!r.days || r.days.has(yday)) fromYesterday = r.spans.some(([a, b]) => b < a && min < b);
  }
  if (fromYesterday) return true;
  if (!today) return false;
  return today.some(([a, b]) => (b > a ? min >= a && min < b : min >= a));
}

// readable form of the raw string in the UI language
export function formatOh(oh, t) {
  const d = t('days');
  return oh
    .replace(/"([^"]*)"/g, '($1)')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s
      .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (m) => d[m] || m)
      .replace(/\boff\b|\bclosed\b/g, t('offWord'))
      .replace(/-/g, '–'));
}
