'use client';

import { useEffect, useState } from 'react';
import { CITIES, climateFor } from './data';
import { daysBetween, today } from './dates';
import type { CityId } from './types';

export interface Weather {
  /** "forecast" for the coming two weeks, "usual" for the ten-year average. */
  from: 'forecast' | 'usual';
  high: number;
  low: number;
  /** Chance of rain or snow that day, percent */
  wet: number;
}

const cache = new Map<CityId, Promise<Record<string, Weather>>>();

function forecast(city: CityId) {
  let hit = cache.get(city);
  if (!hit) {
    const { lat, lng } = CITIES[city];
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16`;
    hit = fetch(url)
      .then((r) => r.json())
      .then(({ daily }) =>
        Object.fromEntries(
          (daily.time as string[]).map((date, i) => [date, {
            from: 'forecast' as const,
            high: Math.round(daily.temperature_2m_max[i]),
            low: Math.round(daily.temperature_2m_min[i]),
            wet: Math.round(daily.precipitation_probability_max[i] ?? 0),
          }]),
        ),
      )
      .catch(() => {
        cache.delete(city);
        return {};
      });
    cache.set(city, hit);
  }
  return hit;
}

export function useWeather(city: CityId, date: string): Weather {
  const usual = climateFor(city, date);
  const [live, setLive] = useState<{ key: string; weather: Weather } | null>(null);
  const key = `${city}${date}`;
  useEffect(() => {
    const away = daysBetween(today(), date);
    if (away < 0 || away > 15) return;
    let gone = false;
    void forecast(city).then((all) => !gone && all[date] && setLive({ key, weather: all[date] }));
    return () => void (gone = true);
  }, [city, date, key]);
  if (live?.key === key) return live.weather;
  return { from: 'usual', high: Math.round(usual.high), low: Math.round(usual.low), wet: Math.round(usual.wetDaysPct) };
}
