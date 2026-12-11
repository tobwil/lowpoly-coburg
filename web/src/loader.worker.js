// Fetches and decodes city chunks away from the main thread, so the map keeps moving smoothly while
// new parts of the city stream in (see decode.js).
import { useDataCache } from './datacache.js';
import { decode, transferables } from './decode.js';

self.onmessage = async (e) => {
  const { id, kind, url, opts, version } = e.data;
  if (kind === 'version') { useDataCache(version); return; }
  try {
    const v = await decode(kind, url, opts);
    self.postMessage({ id, v }, transferables(v));
  } catch (err) {
    self.postMessage({ id, err: String(err && err.message || err) });
  }
};
