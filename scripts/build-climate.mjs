// Ten-year weather averages per half-month, from Open-Meteo's free archive (no key).
// Run: node scripts/build-climate.mjs
import { writeFileSync } from 'node:fs';

const CITIES = {
  budapest: [47.4979, 19.0402],
  vienna: [48.2082, 16.3738],
  prague: [50.0755, 14.4378],
};
const FROM = 2016;
const TO = 2025;

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

const entries = await Promise.all(
  Object.entries(CITIES).map(async ([city, [lat, lng]]) => {
    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}` +
      `&start_date=${FROM}-01-01&end_date=${TO}-12-31` +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,daylight_duration&timezone=auto';
    const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
    if (!res.ok) throw new Error(`${city}: ${res.status} ${await res.text()}`);
    const { daily } = await res.json();
    const bins = Array.from({ length: 24 }, () => ({ hi: [], lo: [], wet: [], light: [] }));
    daily.time.forEach((day, i) => {
      if (daily.temperature_2m_max[i] == null) return;
      const [, m, d] = day.split('-').map(Number);
      const bin = bins[(m - 1) * 2 + (d > 15 ? 1 : 0)];
      bin.hi.push(daily.temperature_2m_max[i]);
      bin.lo.push(daily.temperature_2m_min[i]);
      bin.wet.push(daily.precipitation_sum[i] >= 1 ? 1 : 0);
      bin.light.push(daily.daylight_duration[i] / 3600);
    });
    return [
      city,
      bins.map((b) => ({
        high: Math.round(mean(b.hi)),
        low: Math.round(mean(b.lo)),
        wetDaysPct: Math.round(mean(b.wet) * 100),
        daylightHours: Math.round(mean(b.light) * 10) / 10,
      })),
    ];
  }),
);

writeFileSync(
  'src/data/climate.json',
  JSON.stringify({ source: 'Open-Meteo ERA5 archive', years: `${FROM}-${TO}`, halfMonths: Object.fromEntries(entries) }, null, 1),
);
for (const [city, bins] of entries) console.log(city, 'early Mar', bins[4], 'early Jul', bins[12]);
