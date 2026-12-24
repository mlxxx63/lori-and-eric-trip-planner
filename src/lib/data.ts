import areasJson from '@/data/areas.json';
import climateJson from '@/data/climate.json';
import eventsJson from '@/data/events.json';
import placesJson from '@/data/places.json';
import type { CityId, Photo, Place, StayArea, TripEvent } from './types';

export const events = eventsJson as TripEvent[];
export const places = placesJson as Place[];
export const areas = areasJson as StayArea[];

const byId = new Map<string, TripEvent | Place>([...events, ...places].map((x) => [x.id, x]));
export const findRef = (id: string | null) => (id ? byId.get(id) : undefined);
export const isEvent = (x: TripEvent | Place): x is TripEvent => 'startDate' in x;
export const refTitle = (x: TripEvent | Place) => (isEvent(x) ? x.title : x.name);

export interface CityInfo {
  id: CityId;
  name: string;
  country: string;
  airport: string;
  lat: number;
  lng: number;
  /** Official what's-on calendar, for dates we did not research. */
  calendar: string;
}

export const CITIES: Record<CityId, CityInfo> = {
  budapest: { id: 'budapest', name: 'Budapest', country: 'Hungary', airport: 'BUD', lat: 47.4979, lng: 19.0402, calendar: 'https://www.budapestinfo.hu/en/programs' },
  vienna: { id: 'vienna', name: 'Vienna', country: 'Austria', airport: 'VIE', lat: 48.2082, lng: 16.3738, calendar: 'https://www.wien.info/en/now-on' },
  prague: { id: 'prague', name: 'Prague', country: 'Czechia', airport: 'PRG', lat: 50.0755, lng: 14.4378, calendar: 'https://prague.eu/en/whats-on/' },
};

export interface Climate {
  high: number;
  low: number;
  wetDaysPct: number;
  daylightHours: number;
}

/** Ten-year average for that half of the month. */
export function climateFor(city: CityId, iso: string): Climate {
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return (climateJson.halfMonths as Record<CityId, Climate[]>)[city][(month - 1) * 2 + (day > 15 ? 1 : 0)];
}

/** Wikimedia only serves a few fixed widths. */
export const photoSrc = (photo: Photo, width: 250 | 330 | 500 | 960) => photo.src.replace(/\/960px-/, `/${width}px-`);
