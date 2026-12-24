import data from '@/data/flights.json';
import { daysBetween } from './dates';
import type { CityId } from './types';

export type SeasonId = 'march' | 'july';

export interface Journey {
  airlines: string;
  leaves: string;
  arrives: string;
  nextDay: boolean;
  minutes: number;
  via: string[];
}

/** A complete there-and-back ticket for two, priced on Google Flights on the day we checked. */
export interface Itinerary {
  id: string;
  season: SeasonId;
  start: string;
  end: string;
  into: CityId;
  homeFrom: CityId;
  totalCad: number;
  /** A change of planes too short to be relaxed about. Worked out from the times, so only roughly. */
  tight?: string;
  out: Journey;
  home: Journey;
}

export const FLIGHTS_CHECKED = data.checkedOn;
export const itineraries = data.itineraries as Itinerary[];
export const inSeason = (season: SeasonId) => itineraries.filter((i) => i.season === season).sort((a, b) => a.totalCad - b.totalCad);
export const cheapest = (season: SeasonId) => inSeason(season)[0];

/** The priced ticket closest to their own plan, if one is close enough to mean anything. */
export function closestTo(start: string, into: CityId, homeFrom: CityId): Itinerary | null {
  const near = itineraries
    .filter((i) => Math.abs(daysBetween(i.start, start)) <= 10)
    .map((i) => ({ i, off: Math.abs(daysBetween(i.start, start)) + (i.into === into ? 0 : 20) + (i.homeFrom === homeFrom ? 0 : 20) }))
    .sort((a, b) => a.off - b.off);
  return near[0]?.i ?? null;
}

/** Hubs inside the European border zone. Everyone's passport is checked at the first one they land at. */
const INSIDE = ['Frankfurt', 'Munich', 'Zurich', 'Brussels', 'Vienna', 'Amsterdam', 'Paris', 'Warsaw', 'Copenhagen', 'Lisbon', 'Reykjavik'];
/** Where the passport line comes between two flights, or null when it is only at the end with nothing left to miss. */
export const borderStop = (j: Journey) => j.via.find((v) => INSIDE.includes(v)) ?? null;

export const duration = (minutes: number) => `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
