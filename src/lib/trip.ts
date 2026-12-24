import { addDays, daysBetween, partOfDay } from './dates';
import { findRef, isEvent } from './data';
import { runsOn, startOn } from './suggest';
import type { CityId, Leg, PlanItem, Route, Slot, Trip } from './types';

export type DayKind = 'fly-out' | 'arrive' | 'stay' | 'move' | 'fly-home';

export interface Day {
  /** 1 is the day they leave Halifax. */
  number: number;
  date: string;
  kind: DayKind;
  city: CityId;
  /** The city they leave that morning, on train days. */
  from: CityId | null;
  /** 0 on the first day in a city. */
  dayInCity: number;
}

export const nightsTotal = (legs: Leg[]) => legs.reduce((n, l) => n + l.nights, 0);
/** Overnight flight out, then the nights, then home the same day they leave. */
export const homeDate = (route: Pick<Route, 'start' | 'legs'>) => addDays(route.start, nightsTotal(route.legs) + 1);

export function buildDays(route: Pick<Route, 'start' | 'legs'>): Day[] {
  const days: Day[] = [
    { number: 1, date: route.start, kind: 'fly-out', city: route.legs[0].city, from: null, dayInCity: 0 },
  ];
  let date = addDays(route.start, 1);
  route.legs.forEach((leg, i) => {
    for (let n = 0; n < leg.nights; n++) {
      days.push({
        number: days.length + 1,
        date,
        kind: n > 0 ? 'stay' : i === 0 ? 'arrive' : 'move',
        city: leg.city,
        from: n === 0 && i > 0 ? route.legs[i - 1].city : null,
        dayInCity: n,
      });
      date = addDays(date, 1);
    }
  });
  const last = route.legs[route.legs.length - 1];
  days.push({ number: days.length + 1, date, kind: 'fly-home', city: last.city, from: last.city, dayInCity: last.nights });
  return days;
}

/** Share nights out evenly, extra ones to the first city and then the last. */
export function splitNights(cities: CityId[], nights: number): Leg[] {
  const base = Math.floor(nights / cities.length);
  let extra = nights - base * cities.length;
  const legs = cities.map((city) => ({ city, nights: base }));
  for (const i of [0, legs.length - 1, 1]) if (extra > 0 && legs[i]) { legs[i].nights++; extra--; }
  return legs;
}

export const liveItems = (trip: Trip) => Object.values(trip.items).filter((i) => !i.deleted);

/** In the order they were added, except that things with a time follow the clock. */
export function itemsOn(trip: Trip, date: string, slot?: Slot): PlanItem[] {
  const list = liveItems(trip)
    .filter((i) => i.date === date && (!slot || i.slot === slot))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const timed = list.filter((i) => i.time).sort((a, b) => a.time!.localeCompare(b.time!));
  return list.map((i) => (i.time ? timed.shift()! : i));
}

/** Moves something to another day. A concert takes its start time on the new day, anything else keeps what they set. */
export function moveTo(item: PlanItem, date: string, slot: Slot = item.slot): Pick<PlanItem, 'date' | 'slot' | 'time'> {
  const ref = findRef(item.refId);
  const ours = ref && isEvent(ref) && (!item.time || item.time === startOn(ref, item.date));
  if (!ours) return { date, slot, time: item.time };
  const time = startOn(ref, date);
  return { date, slot: time ? partOfDay(time) : slot, time };
}

/** Everything saved for later, or left without a day after the dates changed. */
export const ideas = (trip: Trip) => itemsOn(trip, '');

/**
 * Change dates, order or nights without losing the plan. Ordinary items keep their place
 * in the city ("second day in Vienna"). Dated events stay on their date if that still works,
 * and otherwise go to the ideas list, because a concert does not move with the trip.
 */
export function changeRoute(trip: Trip, next: Omit<Route, 'updatedAt'>, now: number): { trip: Trip; parked: PlanItem[] } {
  const before = new Map(buildDays(trip.route).map((d) => [d.date, d]));
  const after = buildDays(next);
  const cityDays = (city: CityId) => after.filter((d) => d.city === city && d.kind !== 'fly-out' && d.kind !== 'fly-home');
  const parked: PlanItem[] = [];
  const items = { ...trip.items };

  for (const item of liveItems(trip)) {
    const old = item.date ? before.get(item.date) : undefined;
    if (!old) continue;
    const ref = findRef(item.refId);
    let date = '';
    if (ref && isEvent(ref)) {
      const sameDay = after.find((d) => d.date === item.date && d.city === ref.city && d.kind !== 'fly-out');
      date = sameDay?.date ?? '';
      if (!date) date = cityDays(ref.city).find((d) => runsOn(ref, d.date) && d.dayInCity === old.dayInCity)?.date ?? '';
    } else if (old.kind === 'fly-out') {
      date = next.start;
    } else if (old.kind === 'fly-home') {
      date = homeDate(next);
    } else {
      const options = cityDays(old.city);
      date = options[old.dayInCity]?.date ?? '';
    }
    if (date === item.date) continue;
    items[item.id] = { ...item, ...moveTo(item, date), updatedAt: now };
    if (!date) parked.push(items[item.id]);
  }
  return { trip: { ...trip, items, route: { ...next, updatedAt: now } }, parked };
}

export const daysUntil = (start: string, today: string) => daysBetween(today, start);
