import data from '@/data/practical.json';
import type { CityId, LocalCurrency } from './types';

interface Price {
  name: string;
  price: number;
  currency: LocalCurrency;
  note: string;
}
interface Note {
  id: string;
  title: string;
  body: string;
  sourceUrl: string;
}
export interface TrainLine {
  id: string;
  from: CityId;
  to: CityId;
  minutes: number;
  frequency: string;
  fromStation: string;
  toStation: string;
  operators: string;
  fareFrom: number;
  fareTypical: number;
  currency: LocalCurrency;
  bookAhead: string;
  bookUrl: string;
  tip: string;
  sourceUrl: string;
}
type Season = 'both' | 'march' | 'july';

interface Practical {
  checkedOn: string;
  trains: TrainLine[];
  airports: { city: CityId; name: string; code: string; best: string; options: (Price & { minutes: number })[]; sourceUrl: string }[];
  transit: { city: CityId; summary: string; passes: Price[]; seniorNote: string; watchOut: string; sourceUrl: string }[];
  entry: (Note & { appliesTo: Season })[];
  money: { city: CityId; currency: LocalCurrency; currencyName: string; summary: string; tipping: string; watchOut: string; sourceUrl: string }[];
  phrases: { city: CityId; language: string; speech: string; items: { english: string; local: string; say: string }[] }[];
  tips: (Note & { city: CityId | null })[];
  checklist: { id: string; when: string; season: Season; text: string; note: string }[];
}

/** Trains, tickets, money, border rules and words, looked up in December 2026. */
export const practical = data as Practical;

/** The checklist for their time of year, or all of it before they have picked one. */
export const checklistFor = (season: 'march' | 'july' | null) =>
  practical.checklist.filter((c) => !season || c.season === 'both' || c.season === season);
