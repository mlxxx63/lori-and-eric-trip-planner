import { areas, findRef, isEvent } from './data';
import { addDays, isSummer } from './dates';
import { closestTo } from './flights';
import { nightlyCad, toCad, type Rates } from './money';
import { liveItems } from './trip';
import type { CityId, PlanItem, Trip } from './types';

/** Marks the flights they booked, so what they paid replaces our guess instead of adding to it. */
export const FLIGHT = 'flight';
export const bookedFlights = (trip: Trip) => liveItems(trip).filter((i) => i.refId === FLIGHT);

/** First and last night in each city. */
export function stayDates(trip: Trip): Record<string, { city: CityId; from: string; to: string; nights: number }> {
  let date = addDays(trip.route.start, 1);
  return Object.fromEntries(
    trip.route.legs.map(({ city, nights }) => {
      const from = date;
      date = addDays(date, nights);
      return [city, { city, from, to: date, nights }];
    }),
  );
}

/** What two people might spend, in Canadian dollars. Everything here is an estimate and shown as one. */
export function estimate(trip: Trip, rates: Rates) {
  const { start, legs } = trip.route;
  const july = isSummer(start);
  const ticket = closestTo(start, legs[0].city, legs[legs.length - 1].city);
  let stays = 0;
  for (const { city, nights } of legs) {
    const chosen = findRef(trip.stays[city]?.deleted ? null : (trip.stays[city]?.refId ?? null));
    const hotel = chosen && !isEvent(chosen) ? nightlyCad(chosen, july, rates) : null;
    const typical = areas.filter((a) => a.city === city).flatMap((a) => (july ? a.nightlyEURJuly : a.nightlyEURMarch) ?? []);
    stays += nights * (hotel ?? toCad(typical.reduce((n, x) => n + x, 0) / typical.length, 'EUR', rates));
  }
  const sum = (items: PlanItem[]) => items.reduce((n, i) => n + (i.costCad ?? 0), 0);
  const plans = sum(liveItems(trip).filter((i) => i.date && i.refId !== FLIGHT));
  const paid = sum(bookedFlights(trip));
  const flights = paid || ticket?.totalCad || null;
  return { flights, paid: paid > 0, stays: Math.round(stays / 10) * 10, plans, total: Math.round(((flights ?? 0) + stays + plans) / 50) * 50 };
}
