// Visitor statistics with Umami (cookieless, see datenschutz.html). Counts what is used, never who:
// no search text, no name from the certificate, no position, no camera coordinates. The script tag in
// index.html loads Umami only on the public domains, honours Do Not Track and leaves out #… and ?… from
// page views. Opt-out per device: localStorage 'umami.disabled' (switch on the privacy page).
// Events fired before the script has loaded wait in a short queue.

const queue = [];
let timer = null;

function flush() {
  const u = window.umami;
  if (!u || typeof u.track !== 'function') return false;
  while (queue.length) {
    const [name, data] = queue.shift();
    try { u.track(name, data); } catch { /* statistics must never break the map */ }
  }
  clearInterval(timer);
  timer = null;
  return true;
}

/** count an event; data holds only short ids and choices (strings, max a few properties) */
export function track(name, data) {
  if (queue.length >= 30) return; // script blocked or not loaded: keep nothing around
  queue.push([name, data && Object.keys(data).length ? data : undefined]);
  if (flush() || timer) return;
  let tries = 0;
  timer = setInterval(() => {
    if (flush() || ++tries > 40) { clearInterval(timer); timer = null; } // give up after ~20 s
  }, 500);
}
