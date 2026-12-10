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

const UA = { 'User-Agent': 'lowpoly-coburg (https://github.com/tobwil/lowpoly-coburg)' };

/** Cut text after the last full sentence before max characters. */
function clip(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  return (end > max * 0.5 ? cut.slice(0, end + 1) : cut + ' …').trim();
}

/** Intro and history section from the plain-text article (headings as "== Title =="). */
function sections(text: string) {
  const lines = text.split('\n');
  let intro: string[] = [];
  let history: string[] | null = null;
  let current: string[] | null = intro;
  for (const line of lines) {
    const h2 = line.match(/^==\s*([^=].*?)\s*==\s*$/);
    if (h2) {
      if (history && current === history) current = null; // history section ended
      else if (!history && /geschichte|historie/i.test(h2[1])) current = history = [];
      else current = null;
      continue;
    }
    if (/^===+.*===+\s*$/.test(line)) continue; // drop sub-headings, keep their text
    if (current) current.push(line);
  }
  const join = (a: string[]) => a.join('\n').replace(/\n{2,}/g, '\n').trim();
  return { intro: join(intro), history: history ? join(history) : '' };
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const title = url.searchParams.get('t') ?? '';
  try {
    if (!(await allowList(url.origin)).has(title)) {
      return Response.json({ error: 'unknown title' }, { status: 404, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=3600' } });
    }
    const api =
      'https://de.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&format=json&formatversion=2&titles=' +
      encodeURIComponent(title);
    let out: { t: string; x: string; h?: string; u: string | null } | null = null;
    const res = await fetch(api, { headers: UA });
    if (res.ok) {
      const page = (await res.json())?.query?.pages?.[0];
      if (page?.extract) {
        const { intro, history } = sections(page.extract);
        out = {
          t: page.title,
          x: clip(intro, 900),
          h: history ? clip(history, 1400) : '',
          u: 'https://de.wikipedia.org/wiki/' + encodeURIComponent(page.title.replace(/ /g, '_')),
        };
      }
    }
    if (!out) {
      // fallback: REST summary (intro only)
      const r2 = await fetch('https://de.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')), { headers: UA });
      if (!r2.ok) throw new Error(`Wikipedia: HTTP ${r2.status}`);
      const d = await r2.json();
      out = { t: d.title, x: d.extract ?? '', u: d.content_urls?.desktop?.page ?? null };
    }
    return Response.json(out, {
      headers: { 'Cache-Control': 'public, max-age=86400', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=604800, stale-while-revalidate=86400' },
    });
  } catch (err) {
    return Response.json({ error: String((err as Error).message || err) }, { status: 502, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=300' } });
  }
};

export const config: Config = { path: '/api/wiki' };
