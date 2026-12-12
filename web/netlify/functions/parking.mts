/**
 * GET /api/parking – free spaces in Coburg's car parks, for the "Getting here" panel.
 *
 * Coburg does not publish an open occupancy feed yet. This function is the hook for one:
 * set the environment variable PARKING_FEED_URL to a JSON endpoint that returns
 *   { "garages": [ { "name": "Parkhaus Mauer", "free": 123, "total": 443 }, ... ] }
 * (or adapt `normalise` below to the format the operator offers, e.g. DATEX II).
 * Names are matched against the car park names on the map. Without a feed the answer is empty
 * and the page shows the static capacities from OpenStreetMap.
 */
import type { Config } from '@netlify/functions';

/**
 * A query string (?x=1) would get its own CDN cache entry and run the function again, so it is refused with a cheap,
 * cached 400. (Not a redirect: Netlify appends the query string to a redirect's Location again, which loops.)
 */
const plainAddress = (url: URL) =>
  new Response(`Use ${url.pathname} without a query string.\n`, { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=86400' } });

type Garage = { free: number; total?: number };

function normalise(data: any): Record<string, Garage> {
  const out: Record<string, Garage> = {};
  const list = Array.isArray(data) ? data : data?.garages ?? data?.parkings ?? [];
  for (const g of list) {
    const name = g.name ?? g.id;
    const free = Number(g.free ?? g.frei ?? g.available);
    if (name && Number.isFinite(free)) out[String(name)] = { free, total: g.total !== undefined ? Number(g.total) : undefined };
  }
  return out;
}

export default async (req: Request) => {
  const url = new URL(req.url);
  if (url.search) return plainAddress(url);
  const feed = Netlify.env.get('PARKING_FEED_URL');
  const headers = { 'Cache-Control': 'public, max-age=60', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=120' };
  if (!feed) return Response.json({ t: Math.floor(Date.now() / 1000), source: null, garages: {} }, { headers });
  try {
    const res = await fetch(feed, { headers: { 'User-Agent': 'lowpoly-coburg' } });
    if (!res.ok) throw new Error(`feed: HTTP ${res.status}`);
    const garages = normalise(await res.json());
    return Response.json({ t: Math.floor(Date.now() / 1000), source: new URL(feed).host, garages }, { headers });
  } catch (err) {
    return Response.json({ error: String((err as Error).message || err), garages: {} }, { status: 502, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=60' } });
  }
};

export const config: Config = { path: '/api/parking' };
