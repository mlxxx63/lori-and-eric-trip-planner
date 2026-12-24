import type { Slot } from './types';

// All trip dates are plain YYYY-MM-DD strings handled in UTC, so clock changes
// (Canada 14 March, Europe 28 March 2027) can never shift a day.
const DAY = 86_400_000;

export const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number) => new Date(toTime(iso) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY);
/** 0 = Sunday */
export const weekday = (iso: string) => new Date(toTime(iso)).getUTCDay();
export const monthOf = (iso: string) => Number(iso.slice(5, 7));
/** May to September. The rest of the year follows what we found out for March. */
export const isSummer = (iso: string) => monthOf(iso) >= 5 && monthOf(iso) <= 9;

const formats = {
  /** Tuesday 9 March */
  long: { weekday: 'long', day: 'numeric', month: 'long' },
  /** Tuesday 9 March 2027 */
  full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  /** Tue 9 Mar */
  short: { weekday: 'short', day: 'numeric', month: 'short' },
  /** 9 March */
  day: { day: 'numeric', month: 'long' },
  /** March 2027 */
  month: { month: 'long', year: 'numeric' },
  weekday: { weekday: 'long' },
  weekdayShort: { weekday: 'short' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const cache = new Map<string, Intl.DateTimeFormat>();

export function formatDate(iso: string, style: keyof typeof formats = 'long') {
  let f = cache.get(style);
  if (!f) {
    // en-GB gives day before month without commas, which reads the same everywhere on the trip.
    f = new Intl.DateTimeFormat('en-GB', { ...formats[style], timeZone: 'UTC' });
    cache.set(style, f);
  }
  return f.format(toTime(iso)).replace(',', '');
}

/** 9 to 23 March, 28 June to 5 July, or 16 March 2027 to 16 January 2028 */
export function formatRange(from: string, to: string) {
  if (from === to) return formatDate(from, 'day');
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${formatDate(from, 'day')} ${from.slice(0, 4)} to ${formatDate(to, 'day')} ${to.slice(0, 4)}`;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} to ${formatDate(to, 'day')}`;
  return `${formatDate(from, 'day')} to ${formatDate(to, 'day')}`;
}

/** 7 pm, 10:30 am */
export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

export const partOfDay = (hhmm: string): Slot => (hhmm < '12:00' ? 'morning' : hhmm < '17:00' ? 'afternoon' : 'evening');

/** Today in the visitor's own time zone. */
export function today(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
