import { events, isEvent, places } from './data';
import { daysBetween, formatDate, isSummer, partOfDay, weekday } from './dates';
import type { Day } from './trip';
import type { BestTime, CityId, Place, Slot, TripEvent } from './types';

/** The two windows we looked up dated events for. Outside them we say so instead of showing an empty list. */
export const RESEARCHED = [
  { from: '2027-02-28', to: '2027-03-29' },
  { from: '2027-06-24', to: '2027-07-22' },
];
export const isResearched = (date: string) => RESEARCHED.some((w) => w.from <= date && date <= w.to);

export const runsOn = (e: TripEvent, date: string) =>
  e.startDate <= date && date <= e.endDate && !e.notOn?.includes(date) && (e.daysOfWeek.length === 0 || e.daysOfWeek.includes(weekday(date)));

/** The time it starts that day, if we know it. */
export const startOn = (e: TripEvent, date: string): string | null =>
  !runsOn(e, date) ? null : typeof e.starts === 'string' ? e.starts : (e.starts?.[date] ?? null);

const span = (e: TripEvent) => daysBetween(e.startDate, e.endDate);

/** What is on in that city that day, rarest first: a one-night concert beats a six-month exhibition. */
export const eventsOn = (city: CityId, date: string) =>
  events
    .filter((e) => e.city === city && e.category !== 'holiday' && runsOn(e, date))
    .sort((a, b) => span(a) - span(b) || Number(a.dateStatus === 'expected') - Number(b.dateStatus === 'expected'));

export const holidayOn = (city: CityId, date: string) =>
  events.find((e) => e.city === city && e.category === 'holiday' && runsOn(e, date));

export type Group = 'see' | 'eat' | 'evening' | 'daytrip';

export function groupOf(p: Place): Group | null {
  if (p.kind === 'hotel') return null;
  if (p.kind === 'daytrip') return 'daytrip';
  if (p.kind === 'restaurant' || p.kind === 'cafe') return 'eat';
  if (p.kind === 'music' || p.kind === 'bar' || p.slot === 'evening') return 'evening';
  return 'see';
}

/** Why a place will not work on a date, or null if it is fine. */
export function closedReason(p: Place, date: string): string | null {
  const summer = isSummer(date);
  if (summer ? !p.availableJuly : !p.availableMarch) return summer ? 'Closed for the summer' : 'Not open this early in the year';
  if (p.closedDays.includes(weekday(date))) return `Closed on ${formatDate(date, 'weekday')}s`;
  return null;
}

/** Open places first, otherwise in the order they were researched (essentials first). */
export function placesFor(city: CityId, date: string, group: Group) {
  return places
    .filter((p) => p.city === city && groupOf(p) === group)
    .map((place) => ({ place, closed: closedReason(place, date) }))
    .sort((a, b) => Number(!!a.closed) - Number(!!b.closed));
}

export function toSlot(best: BestTime, fallback: Slot = 'afternoon'): Slot {
  if (best === 'any') return fallback;
  return best === 'midday' ? 'afternoon' : best;
}

/** Where something goes in a day. A concert at 7 pm belongs in the evening, whichever part they were filling in. */
export function slotFor(ref: Place | TripEvent, date: string, wanted: Slot | null = null): Slot {
  const starts = isEvent(ref) ? startOn(ref, date) : null;
  return starts ? partOfDay(starts) : (wanted ?? toSlot(ref.slot));
}

type Point = { lat: number; lng: number };
export function km(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6371;
}

export interface Draft {
  slot: Slot;
  ref: Place | TripEvent;
}

/** Two sights that are close together, somewhere to eat, and anything special that night. */
export function draftDay(day: Day, used: ReadonlySet<string>): Draft[] {
  if (day.kind === 'fly-out' || day.kind === 'fly-home') return [];
  const taken = new Set(used);
  const drafts: Draft[] = [];
  const free = (group: Group) => placesFor(day.city, day.date, group).filter((x) => !x.closed && !taken.has(x.place.id)).map((x) => x.place);
  const add = <T extends Place | TripEvent>(slot: Slot, ref: T | undefined) => {
    if (ref) {
      taken.add(ref.id);
      drafts.push({ slot, ref });
    }
    return ref;
  };
  /** Trade a little fame for a shorter walk. */
  const nearest = <T extends Place>(list: T[], from: Point | undefined, perRank: number) =>
    from ? list.map((p, i) => ({ p, score: km(p, from) + i * perRank })).sort((a, b) => a.score - b.score)[0]?.p : list[0];

  const tired = day.kind === 'arrive' || day.kind === 'move';
  const today = eventsOn(day.city, day.date).filter((e) => !taken.has(e.id) && e.dateStatus === 'confirmed' && !e.someNights);
  let here: Point | undefined;

  if (!tired) {
    here = add('morning', free('see').find((p) => p.slot !== 'evening' && p.slot !== 'afternoon'));
    add('afternoon', nearest(free('eat').filter((p) => p.level !== 'treat' && p.slot !== 'evening'), here, 0.12));
  }

  const outdoors = today.find((e) => ['market', 'festival', 'tradition'].includes(e.category) && e.slot !== 'evening' && km(e, here ?? e) < 6);
  const easy = free('see').filter((p) => p.slot !== 'morning' && (!tired || p.walking === 'easy'));
  here = add('afternoon', outdoors ?? nearest(easy, here, 0.25)) ?? here;

  const tonight = tired ? undefined : today.find((e) => slotFor(e, day.date) === 'evening' && span(e) <= 31 && ['music', 'show', 'festival'].includes(e.category));
  const supper = () => add('evening', nearest(free('eat').filter((p) => p.kind === 'restaurant' && p.level !== 'treat'), tonight ?? here, 0.12));
  // An opera that starts at six leaves no time to eat first
  const early = tonight && (startOn(tonight, day.date) ?? '19:00') < '18:30';
  if (!early) supper();
  add('evening', tonight ?? (tired ? undefined : nearest(free('evening'), here, 0.4)));
  if (early) supper();
  return drafts;
}
