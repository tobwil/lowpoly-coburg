/**
 * GET /api/wiki?t=<article> – intro of a German Wikipedia article (CC BY-SA 4.0) for a landmark card.
 * Only titles that the map itself lists (meta.json labels) are served, so this is no open proxy.
 * Answers stay a week in the shared CDN cache.
 */
import type { Config } from '@netlify/functions';

let allowed: { set: Set<string>; at: number } | null = null;

async function allowList(origin: string) {
  if (allowed && Date.now() - allowed.at < 60 * 60 * 1000) return allowed.set;
  const res = await fetch(new URL('/data/meta.json', origin));
  if (!res.ok) throw new Error(`meta.json: HTTP ${res.status}`);
  const meta = await res.json();
  allowed = { set: new Set((meta.labels ?? []).map((l: { wiki?: string }) => l.wiki).filter(Boolean)), at: Date.now() };
  return allowed.set;
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const title = url.searchParams.get('t') ?? '';
  try {
    if (!(await allowList(url.origin)).has(title)) {
      return Response.json({ error: 'unknown title' }, { status: 404, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=3600' } });
    }
    const res = await fetch('https://de.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')), {
      headers: { 'User-Agent': 'lowpoly-coburg (https://github.com/tobwil/lowpoly-coburg)' },
    });
    if (!res.ok) throw new Error(`Wikipedia: HTTP ${res.status}`);
    const d = await res.json();
    return Response.json(
      { t: d.title, x: d.extract ?? '', u: d.content_urls?.desktop?.page ?? null },
      { headers: { 'Cache-Control': 'public, max-age=86400', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=604800, stale-while-revalidate=86400' } },
    );
  } catch (err) {
    return Response.json({ error: String((err as Error).message || err) }, { status: 502, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=300' } });
  }
};

export const config: Config = { path: '/api/wiki' };
