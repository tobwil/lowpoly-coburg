// The city's data files (c_/b_/g_ chunks) are kept in the browser's Cache Storage, one cache per data
// version. A second visit, or a reload after the phone dropped the page from memory, takes them from
// there without asking the server again. A new data build has a new version (meta.json changes), and
// older caches are removed. Works in the page and in the loader worker; without Cache Storage (no
// HTTPS, private mode in some browsers) everything simply comes from the network as before.
const PREFIX = 'coburg-data-';
let cacheP = null;

/** short, stable fingerprint of a text (FNV-1a), used as the data version */
export function fingerprint(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + '-' + text.length.toString(36);
}

/** open the cache of this data version; with `prune`, delete the caches of older versions */
export function useDataCache(version, prune = false) {
  const g = globalThis;
  if (!version || !g.caches || !g.isSecureContext) { cacheP = Promise.resolve(null); return cacheP; }
  const name = PREFIX + version;
  cacheP = g.caches.open(name).then((c) => {
    if (prune) g.caches.keys().then((ks) => ks.filter((k) => k.startsWith(PREFIX) && k !== name).forEach((k) => g.caches.delete(k))).catch(() => {});
    return c;
  }).catch(() => null);
  return cacheP;
}

/** fetch through the data cache: a stored copy if there is one, else the network (and store it) */
export async function cachedFetch(url) {
  const c = cacheP ? await cacheP : null;
  const key = new URL(url, globalThis.location.href).href;
  if (c) {
    try { const hit = await c.match(key); if (hit) return hit; } catch { /* cache unreadable */ }
  }
  const r = await fetch(key);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  if (c) c.put(key, r.clone()).catch(() => { /* quota: fine, the network still works */ });
  return r;
}
