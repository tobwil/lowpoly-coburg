/**
 * GET /api/fahrplan – the train timetable of the map (transit.json, see pipeline/transit.py).
 *
 * transit.json only covers two weeks (and gtfs.de gives the trips new ids with each timetable edition, which the
 * live delays of /api/realtime depend on). So it is not only built with the site: the GitHub workflow
 * .github/workflows/fahrplan.yml builds it again weekly (earlier for a new gtfs.de edition) and puts it on the branch "fahrplan" of the
 * repository. This function answers with the newer of that file and the one deployed with the site (field "built",
 * then the first service date), so a failed or missing refresh falls back to the deployed timetable.
 *
 * The CDN keeps the answer for an hour (a new deploy clears it), so GitHub sees about one request an hour.
 */
import type { Config } from '@netlify/functions';

const BRANCH_URL = 'https://raw.githubusercontent.com/tobwil/lowpoly-coburg/fahrplan/';

/**
 * A query string (?x=1) would get its own CDN cache entry and run the function again, so it is refused with a cheap,
 * cached 400. (Not a redirect: Netlify appends the query string to a redirect's Location again, which loops.)
 */
const plainAddress = (url: URL) =>
  new Response(`Use ${url.pathname} without a query string.\n`, { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=86400' } });

type Timetable = { built?: number; dates?: string[]; trips?: unknown[] };

/** The file as text plus what is needed to compare it, or null if it cannot be used. */
async function load(url: string | URL): Promise<{ text: string; built: number; first: string } | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'lowpoly-coburg (https://github.com/tobwil/lowpoly-coburg)' }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const text = await res.text();
    const d = JSON.parse(text) as Timetable;
    if (!Array.isArray(d.trips) || !d.trips.length || !Array.isArray(d.dates) || !d.dates.length) return null;
    return { text, built: Number(d.built) || 0, first: String(d.dates[0]) };
  } catch {
    return null;
  }
}

export default async (req: Request) => {
  const url = new URL(req.url);
  if (url.search) return plainAddress(url);
  const [branch, deployed] = await Promise.all([load(BRANCH_URL + 'transit.json'), load(new URL('/data/transit.json', url.origin))]);
  const newer = (a: typeof branch, b: typeof branch) => (a!.first !== b!.first ? a!.first > b!.first : a!.built > b!.built);
  const pick = branch && deployed ? (newer(branch, deployed) ? branch : deployed) : branch || deployed;
  if (!pick) {
    return Response.json({ error: 'timetable unavailable' }, { status: 502, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=60' } });
  }
  return new Response(pick.text, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Fahrplan': pick === branch ? 'branch' : 'deploy',
      'Cache-Control': 'public, max-age=600',
      'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
};

export const config: Config = { path: '/api/fahrplan' };
