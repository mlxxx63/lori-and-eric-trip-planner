export const CITY_IDS = ['budapest', 'vienna', 'prague'] as const;
export type CityId = (typeof CITY_IDS)[number];

export const SLOTS = ['morning', 'afternoon', 'evening'] as const;
/** The three parts of a day someone can plan into. */
export type Slot = (typeof SLOTS)[number];
/** When a place or event suits best. "midday" lands in the afternoon slot, "any" goes anywhere. */
export type BestTime = Slot | 'midday' | 'any';

export type LocalCurrency = 'HUF' | 'EUR' | 'CZK';

export interface Photo {
  /** 960px wide Wikimedia thumbnail. Use photoSrc() for smaller sizes. */
  src: string;
  width: number;
  height: number;
  /** Commons page, linked for attribution. */
  page: string;
  author: string;
  licence: string;
}

export interface TripEvent {
  id: string;
  city: CityId;
  title: string;
  localTitle: string | null;
  category: 'market' | 'music' | 'festival' | 'exhibition' | 'tradition' | 'food' | 'sport' | 'show' | 'holiday';
  startDate: string;
  endDate: string;
  /** Weekdays it runs on, 0 = Sunday. Empty means every day in the range. */
  daysOfWeek: number[];
  /** Dates inside the range when it is shut. */
  notOn?: string[];
  /** Plays on some nights of the range only, so the calendar has the last word. */
  someNights?: true;
  /** "expected" means the 2027 date was estimated from earlier years. */
  dateStatus: 'confirmed' | 'expected';
  dateNote: string;
  /** When it starts, as 19:30, or a time for each date it differs. Left out when we don't know. */
  starts?: string | Record<string, string>;
  timeNote: string;
  slot: BestTime;
  durationHours: number;
  venue: string;
  address: string;
  lat: number;
  lng: number;
  blurb: string;
  /** One adult, in priceCurrency. 0 is free, null is unknown. */
  priceAmount: number | null;
  priceCurrency: LocalCurrency | null;
  priceNote: string;
  bookAhead: boolean;
  officialUrl: string | null;
  sourceUrl: string;
  photo: Photo | null;
}

export type PlaceKind =
  | 'sight' | 'museum' | 'viewpoint' | 'bath' | 'walk' | 'market' | 'music'
  | 'daytrip' | 'restaurant' | 'cafe' | 'bar' | 'hotel';

export interface Place {
  id: string;
  city: CityId;
  kind: PlaceKind;
  name: string;
  localName: string | null;
  area: string;
  address: string;
  lat: number;
  lng: number;
  blurb: string;
  tip: string;
  slot: BestTime;
  durationHours: number;
  hoursNote: string;
  /** Weekdays it is closed, 0 = Sunday. */
  closedDays: number[];
  availableMarch: boolean;
  availableJuly: boolean;
  seasonNote: string;
  walking: 'easy' | 'some-stairs' | 'hilly';
  /** One adult. For hotels, a double room per night in March. */
  priceAmount: number | null;
  /** Hotels only: a double room per night in early July. */
  priceAmountJuly: number | null;
  priceCurrency: LocalCurrency | null;
  priceNote: string;
  level: 'value' | 'mid' | 'treat' | null;
  bookAhead: boolean;
  officialUrl: string | null;
  sourceUrl: string;
  photo: Photo | null;
}

export interface StayArea {
  id: string;
  city: CityId;
  name: string;
  why: string;
  watchOut: string;
  /** Text that works in an Airbnb or Booking location search. */
  searchText: string;
  lat: number;
  lng: number;
  /** Typical whole apartment for two, per night, estimated. */
  nightlyEURMarch: number | null;
  nightlyEURJuly: number | null;
  sourceUrl: string;
}

export interface Leg {
  city: CityId;
  nights: number;
}

/** Dates, city order and nights always change together, so they share one timestamp. */
export interface Route {
  /** The day they leave Halifax, YYYY-MM-DD. Flights are overnight: they land the next day. */
  start: string;
  legs: Leg[];
  updatedAt: number;
}

export interface PlanItem {
  id: string;
  /** YYYY-MM-DD, or "" while it waits in the ideas list. */
  date: string;
  slot: Slot;
  title: string;
  /** HH:MM or null */
  time: string | null;
  note: string;
  /** id of a TripEvent or Place, or null for something they typed themselves. */
  refId: string | null;
  /** Estimated cost for the two of them in Canadian dollars. */
  costCad: number | null;
  url: string | null;
  order: number;
  updatedAt: number;
  /** Kept as a marker so removing something on one phone also removes it on the other. */
  deleted: boolean;
}

export interface StayChoice {
  name: string;
  url: string | null;
  note: string;
  refId: string | null;
  updatedAt: number;
  deleted: boolean;
}

export interface Trip {
  v: 1;
  /** Long random code. Anyone who has it can open the trip, so it is never listed anywhere. */
  id: string;
  route: Route;
  items: Record<string, PlanItem>;
  stays: Partial<Record<CityId, StayChoice>>;
  /** Packing and booking checklist, keyed by checklist item id. */
  checks: Record<string, { on: boolean; updatedAt: number }>;
}
