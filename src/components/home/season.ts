import { climateFor } from '@/lib/data';
import { cheapest, inSeason, type SeasonId } from '@/lib/flights';
import { formatCad } from '@/lib/money';
import { CITY_IDS } from '@/lib/types';

const range = (list: number[]) => [Math.round(Math.min(...list)), Math.round(Math.max(...list))];
const climate = (date: string) => CITY_IDS.map((c) => climateFor(c, date));

export interface Season {
  id: SeasonId;
  name: string;
  /** The day we suggest leaving. */
  start: string;
  line: string;
  weather: string;
  daylight: string;
  flights: string;
  crowds: string;
  on: string;
  mind: string;
  /** Events worth travelling for, best first. All of them fall while they'd be in that city on the suggested dates. */
  highlights: string[];
}

function facts(id: SeasonId, date: string) {
  const c = climate(date);
  const [hiA, hiB] = range(c.map((x) => x.high));
  const [loA, loB] = range(c.map((x) => x.low));
  const light = Math.round(c.reduce((n, x) => n + x.daylightHours, 0) / c.length);
  const fares = inSeason(id).map((f) => f.totalCad);
  return {
    weather: `${hiA} to ${hiB}° by day, ${loA} to ${loB}° at night`,
    daylight: `About ${light} hours`,
    flights: `${formatCad(fares[0])} to ${formatCad(fares[fares.length - 1])}`,
  };
}

export const SEASONS: Record<SeasonId, Season> = {
  march: {
    id: 'march',
    name: 'Early March',
    start: '2027-03-09',
    line: 'Quiet streets, Easter markets',
    ...facts('march', '2027-03-10'),
    crowds: 'Quiet. You can walk up to most things.',
    on: 'Easter markets in all three cities, Hungary’s National Day on the 15th, opera and concerts in full season',
    mind: 'Pack a warm coat. Prague’s palace gardens and some river boats don’t open until April.',
    highlights: ['vienna-easter-market-schonbrunn', 'budapest-opera-hunyadi-laszlo', 'prague-easter-markets-old-town', 'vienna-eroica-beethoven-palais-lobkowitz'],
  },
  july: {
    id: 'july',
    name: 'Early July',
    start: '2027-07-01',
    line: 'Warm evenings, light until nine',
    ...facts('july', '2027-07-02'),
    crowds: 'Busy. Book the big sights a few weeks ahead.',
    on: 'Free open-air films at Vienna City Hall, Shakespeare in Prague Castle, concerts under the stars in Budapest',
    mind: 'Some afternoons go past 30°. The opera houses in Vienna and Prague close for the summer.',
    highlights: ['vienna-film-festival-rathausplatz', 'prague-shakespeare-castle-romeo', 'budapest-margaret-island-sunset-boulevard', 'vienna-grafenegg-four-seasons'],
  },
};

export const fromPrice = (id: SeasonId) => cheapest(id).totalCad;
