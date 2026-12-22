/**
 * GET /api/realtime – live delays for the Coburg trains.
 *
 * Reads the nationwide GTFS-Realtime feed of gtfs.de (DELFI e.V., CC BY 4.0), keeps only the
 * trips listed in rt-ids.json (written by pipeline/transit.py: the one deployed in /data/ and the one the workflow
 * fahrplan.yml refreshes on the branch "fahrplan", see /api/fahrplan) and answers with
 *   { t: feed timestamp, n: trips matched, trips: { "<trip_id>|<YYYYMMDD>": { c?: 1, u: [[seq, arr, dep, skipped], ...] } } }
 * where arr/dep are delays in seconds (null if unknown). The CDN keeps the answer for a minute,
 * so the 20+ MB feed is fetched at most about once a minute no matter how many people watch. A query string is refused
 * with a cached 400 (it would skip the cache), and Netlify limits each IP address to 60 requests a minute.
 */
import type { Config } from '@netlify/functions';
import GtfsRealtimeBindings from 'gtfs-realtime-bindings';

const FEED_URL = 'https://realtime.gtfs.de/realtime-free.pb';
const { transit_realtime: rt } = GtfsRealtimeBindings;
const TRIP_CANCELED = 3;
const STOP_SKIPPED = 1;

/**
 * A query string (?x=1) would get its own CDN cache entry and run the function again, so it is refused with a cheap,
 * cached 400. (Not a redirect: Netlify appends the query string to a redirect's Location again, which loops.)
 */
const plainAddress = (url: URL) =>
  new Response(`Use ${url.pathname} without a query string.\n`, { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=86400' } });

let idCache: { ids: Set<string>; at: number } | null = null;

const BRANCH_IDS = 'https://raw.githubusercontent.com/tobwil/lowpoly-coburg/fahrplan/rt-ids.json';

async function idList(url: string | URL): Promise<string[]> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const ids = await res.json();
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** Trip ids of both timetables (the map shows the newer one; the older one does no harm here). */
async function tripIds(origin: string): Promise<Set<string>> {
  if (idCache && Date.now() - idCache.at < 30 * 60 * 1000) return idCache.ids;
  const [branch, deployed] = await Promise.all([idList(BRANCH_IDS), idList(new URL('/data/rt-ids.json', origin))]);
  if (!branch.length && !deployed.length) throw new Error('rt-ids.json: not available');
  idCache = { ids: new Set([...branch, ...deployed]), at: Date.now() };
  return idCache.ids;
}

/** Walk the top-level fields of the FeedMessage by hand and decode one entity at a time. */
function* entities(buf: Uint8Array): Generator<[number, Uint8Array]> {
  let pos = 0;
  const varint = () => {
    let shift = 0, val = 0, b;
    do {
      b = buf[pos++];
      val += (b & 0x7f) * 2 ** shift;
      shift += 7;
    } while (b & 0x80);
    return val;
  };
  while (pos < buf.length) {
    const key = varint();
    const field = Math.floor(key / 8), wire = key & 7;
    if (wire === 2) {
      const len = varint();
      yield [field, buf.subarray(pos, pos + len)];
      pos += len;
    } else if (wire === 0) varint();
    else if (wire === 1) pos += 8;
    else if (wire === 5) pos += 4;
    else throw new Error('unexpected wire type ' + wire);
  }
}

export default async (req: Request) => {
  const url = new URL(req.url);
  if (url.search) return plainAddress(url);
  const origin = url.origin;
  try {
    const [ids, feed] = await Promise.all([
      tripIds(origin),
      fetch(FEED_URL, { headers: { 'User-Agent': 'lowpoly-coburg (https://github.com/tobwil/lowpoly-coburg)' } }),
    ]);
    if (!feed.ok) throw new Error(`GTFS-RT: HTTP ${feed.status}`);
    const buf = new Uint8Array(await feed.arrayBuffer());
    let t = 0;
    const trips: Record<string, { c?: 1; u: (number | null)[][] }> = {};
    for (const [field, bytes] of entities(buf)) {
      if (field === 1) {
        t = Number(rt.FeedHeader.decode(bytes).timestamp ?? 0);
        continue;
      }
      if (field !== 2) continue;
      const e = rt.FeedEntity.decode(bytes);
      const tu = e.tripUpdate;
      const id = tu?.trip?.tripId;
      if (!tu || !id || !ids.has(id)) continue;
      const u: (number | null)[][] = [];
      for (const s of tu.stopTimeUpdate ?? []) {
        if (s.stopSequence === null || s.stopSequence === undefined) continue;
        const a = s.arrival?.delay ?? null;
        const d = s.departure?.delay ?? null;
        const skipped = s.scheduleRelationship === STOP_SKIPPED ? 1 : 0;
        if (a === null && d === null && !skipped) continue;
        u.push([s.stopSequence, a, d, skipped]);
      }
      const rec: { c?: 1; u: (number | null)[][] } = { u };
      if (tu.trip.scheduleRelationship === TRIP_CANCELED) rec.c = 1;
      trips[`${id}|${tu.trip.startDate || ''}`] = rec;
    }
    return Response.json(
      { t, n: Object.keys(trips).length, trips },
      { headers: { 'Cache-Control': 'public, max-age=30', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=60, stale-while-revalidate=120' } },
    );
  } catch (err) {
    return Response.json(
      { error: String((err as Error).message || err) },
      { status: 502, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=30' } },
    );
  }
};

export const config: Config = {
  path: '/api/realtime',
  // literal values (read without running the code); the map asks once a minute per open tab; one of the two code-based rules the free plan allows (the other is /mcp)
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
