import { isEvent, refTitle } from './data';
import { formatDate, formatRange, formatTime } from './dates';
import { costForTwo, formatCad, formatLocal, type Rates } from './money';
import { startOn } from './suggest';
import type { Place, TripEvent } from './types';

const LEVEL = { value: 'Good value', mid: 'Mid-range', treat: 'A treat' };
const WALKING = { easy: 'Easy walking', 'some-stairs': 'Some stairs', hilly: 'Hilly' };

export function priceLabel(ref: Place | TripEvent, rates: Rates) {
  const cost = costForTwo(ref, rates);
  if (cost === 0) return 'Free';
  if (cost !== null) return `About ${formatCad(cost)} for two`;
  return 'Check the price';
}

/** The price where they will pay it, for the details view. */
export const localPrice = (ref: Place | TripEvent) =>
  ref.priceAmount && ref.priceCurrency ? `${formatLocal(ref.priceAmount, ref.priceCurrency)} each` : null;

/** Everything a card needs, whether it is a one-night concert or a coffee house. */
export function describe(ref: Place | TripEvent, rates: Rates, date: string) {
  const base = { title: refTitle(ref), local: null as string | null, price: priceLabel(ref, rates), blurb: ref.blurb, photo: ref.photo, bookAhead: ref.bookAhead };
  if (isEvent(ref)) {
    const starts = startOn(ref, date);
    return {
      ...base,
      local: ref.localTitle,
      where: ref.venue,
      facts: [starts ? formatTime(starts) : '', ref.someNights ? 'Some nights only' : ref.startDate === ref.endDate ? 'This day only' : ref.endDate === date ? 'Last day' : `Until ${formatDate(ref.endDate, 'day')}`],
      unsure: ref.dateStatus === 'expected',
      details: [ref.someNights ? 'It plays on some nights only, so check its calendar for this one before you count on it.' : '', ref.timeNote, ref.dateStatus === 'expected' ? `The 2027 date is our best estimate. ${ref.dateNote}` : '', ref.priceNote],
    };
  }
  return {
    ...base,
    local: ref.localName,
    where: ref.area,
    facts: [ref.level ? LEVEL[ref.level] : '', ref.kind === 'restaurant' || ref.kind === 'cafe' || ref.kind === 'bar' ? '' : WALKING[ref.walking]],
    unsure: false,
    details: [ref.tip, ref.hoursNote, ref.seasonNote, ref.priceNote],
  };
}

export const eventDates = (e: TripEvent) => (e.startDate === e.endDate ? formatDate(e.startDate) : formatRange(e.startDate, e.endDate));
