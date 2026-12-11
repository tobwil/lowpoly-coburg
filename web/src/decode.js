// Turning a fetched chunk file into what world.js builds meshes from: numbers in typed arrays (a
// fraction of the memory of plain JS arrays, and they can be handed from the worker to the page
// without copying) and ground pictures decoded off the main thread. Shared by loader.worker.js and the
// fallback in loader.js.
import { cachedFetch } from './datacache.js';

const typed = (a, T) => (a ? T.from(a) : null);
const building = (b) => b && { p: typed(b.p, Int32Array), c: typed(b.c, Uint16Array), i: typed(b.i, Uint32Array), y: typed(b.y, Int16Array) };

export async function decode(kind, url, opts = {}) {
  const r = await cachedFetch(url);
  if (kind === 'img') {
    const blob = await r.blob();
    const o = opts.size ? { resizeWidth: opts.size, resizeHeight: opts.size, resizeQuality: 'high' } : undefined;
    return o ? createImageBitmap(blob, o) : createImageBitmap(blob);
  }
  const d = await r.json();
  if (kind === 'b') return building(d);
  // c_: heights in dm (fit 16 bit in Coburg, 32 bit if not), mask runs, trees, simple buildings
  let hmax = 0, hmin = 0;
  for (const v of d.h) { if (v > hmax) hmax = v; if (v < hmin) hmin = v; }
  return { h: typed(d.h, hmax < 32767 && hmin > -32768 ? Int16Array : Int32Array), m: d.m, t: typed(d.t, Int32Array), b: building(d.b) };
}

/** the buffers inside a decoded result, to hand them over instead of copying */
export function transferables(v) {
  if (!v) return [];
  if (typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap) return [v];
  const out = [];
  const walk = (o) => { for (const x of Object.values(o)) { if (ArrayBuffer.isView(x)) out.push(x.buffer); else if (x && typeof x === 'object' && !Array.isArray(x)) walk(x); } };
  walk(v);
  return out;
}
