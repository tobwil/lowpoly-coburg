// Loading city chunks: in two background workers where the browser allows it (JSON parsing and
// picture decoding then do not stall the main thread), otherwise right here.
import { useDataCache } from './datacache.js';
import { decode } from './decode.js';

const workers = [];
const waiting = new Map();
let seq = 0, rr = 0;
try {
  for (let k = 0; k < 2; k++) {
    const w = new Worker(new URL('./loader.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      const p = waiting.get(e.data.id);
      if (!p) return;
      waiting.delete(e.data.id);
      if (e.data.err) p.reject(new Error(e.data.err)); else p.resolve(e.data.v);
    };
    w.onerror = () => { /* a worker that failed to start: requests fall back to the page */ };
    workers.push(w);
  }
} catch { /* no module workers: decode on the main thread */ }
// image decoding in a worker needs createImageBitmap there (all current browsers)
const workerImages = typeof createImageBitmap === 'function';

/** start the data cache for this version, in the page and in the workers */
export function setDataVersion(version) {
  useDataCache(version, true);
  for (const w of workers) w.postMessage({ kind: 'version', version });
}

/**
 * Load one chunk file. kind: 'c' (city chunk), 'b' (detailed buildings), 'img' (ground picture,
 * opts.size = edge length to scale it to). Resolves with typed arrays or an ImageBitmap.
 */
export function loadChunk(kind, url, opts = {}) {
  const abs = new URL(url, location.href).href;
  if (!workers.length || (kind === 'img' && !workerImages)) return decode(kind, abs, opts);
  return new Promise((resolve, reject) => {
    const id = ++seq;
    waiting.set(id, { resolve, reject });
    workers[rr++ % workers.length].postMessage({ id, kind, url: abs, opts });
  }).catch(() => decode(kind, abs, opts)); // a worker error: try once more on the main thread
}
