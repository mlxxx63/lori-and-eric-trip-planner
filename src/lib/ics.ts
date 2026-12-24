import { CITIES, findRef } from './data';
import { addDays } from './dates';
import { buildDays, liveItems } from './trip';
import type { Trip } from './types';

const text = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
const day = (iso: string) => iso.replaceAll('-', '');
const PART = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

/** Calendar lines may be 75 bytes at most, so longer ones carry on after a space. */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 73) {
    let cut = 60;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 73) cut--;
    if (/[\uD800-\uDBFF]/.test(rest[cut - 1])) cut--;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  return [...out, rest].join('\r\n');
}

/** The trip as a calendar file. Times have no zone, so 7 pm in Vienna stays 7 pm on a Halifax phone. */
export function toCalendar(trip: Trip, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const event = (uid: string, lines: string[]) => ['BEGIN:VEVENT', `UID:${uid}@trip-planner`, `DTSTAMP:${stamp}`, ...lines, 'END:VEVENT'];
  const allDay = (date: string) => [`DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(addDays(date, 1))}`];

  const travel = buildDays(trip.route).flatMap((d) => {
    const city = CITIES[d.city].name;
    const what = { 'fly-out': `Fly to ${city}`, arrive: `Arrive in ${city}`, move: `Train to ${city}`, 'fly-home': 'Fly home to Halifax', stay: '' }[d.kind];
    return what ? event(`day-${d.date}`, [...allDay(d.date), `SUMMARY:${text(what)}`]) : [];
  });
  const plans = liveItems(trip).filter((i) => i.date).flatMap((i) => {
    const ref = findRef(i.refId);
    const when = i.time ? [`DTSTART:${day(i.date)}T${i.time.replace(':', '')}00`, 'DURATION:PT2H'] : allDay(i.date);
    return event(i.id, [
      ...when,
      `SUMMARY:${text(i.time ? i.title : `${PART[i.slot]}: ${i.title}`)}`,
      ...(ref ? [`LOCATION:${text(ref.address)}`] : []),
      ...(i.note || i.url ? [`DESCRIPTION:${text([i.note, i.url].filter(Boolean).join('\n'))}`] : []),
    ]);
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//trip-planner//EN', 'X-WR-CALNAME:Our trip', ...travel, ...plans, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/** Hands the calendar file to the browser to save or open. */
export function saveCalendar(trip: Trip) {
  const url = URL.createObjectURL(new Blob([toCalendar(trip)], { type: 'text/calendar' }));
  Object.assign(document.createElement('a'), { href: url, download: 'our-trip.ics' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
