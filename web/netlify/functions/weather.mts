/**
 * GET /api/weather – current weather in Coburg from Open-Meteo (https://open-meteo.com, CC BY 4.0).
 * Cached for 10 minutes in the shared CDN cache, so Open-Meteo sees one request per 10 minutes.
 */
import type { Config } from '@netlify/functions';

const URL_ =
  'https://api.open-meteo.com/v1/forecast?latitude=50.258&longitude=10.964' +
  '&current=temperature_2m,weather_code,cloud_cover,precipitation,rain,showers,snowfall,wind_speed_10m,wind_direction_10m,is_day' +
  '&timezone=Europe%2FBerlin';

export default async () => {
  try {
    const res = await fetch(URL_, { headers: { 'User-Agent': 'lowpoly-coburg (https://github.com/tobwil/lowpoly-coburg)' } });
    if (!res.ok) throw new Error(`Open-Meteo: HTTP ${res.status}`);
    const data = await res.json();
    const c = data.current ?? {};
    return Response.json(
      {
        time: c.time,
        temp: c.temperature_2m,
        code: c.weather_code,
        cloud: c.cloud_cover,
        precip: c.precipitation,
        rain: (c.rain ?? 0) + (c.showers ?? 0),
        snow: c.snowfall,
        wind: c.wind_speed_10m,
        windDir: c.wind_direction_10m,
        day: c.is_day,
      },
      { headers: { 'Cache-Control': 'public, max-age=300', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=600, stale-while-revalidate=600' } },
    );
  } catch (err) {
    return Response.json({ error: String((err as Error).message || err) }, { status: 502, headers: { 'Netlify-CDN-Cache-Control': 'public, s-maxage=60' } });
  }
};

export const config: Config = { path: '/api/weather' };
