import { CITIES } from './data';
import type { CityId } from './types';

const q = encodeURIComponent;

// Google Flights reads its search from a small base64 protobuf in ?tfs=. It is not a documented
// API, so if it ever changes the worst case is an empty search form.
function varint(n: number): number[] {
  const out: number[] = [];
  while (n > 127) {
    out.push((n & 127) | 128);
    n >>>= 7;
  }
  return [...out, n];
}
const bytes = (field: number, body: number[]) => [...varint((field << 3) | 2), ...varint(body.length), ...body];
const text = (field: number, s: string) => bytes(field, [...new TextEncoder().encode(s)]);
const number = (field: number, n: number) => [...varint(field << 3), ...varint(n)];
const flight = (date: string, from: string, to: string) => bytes(3, [...text(2, date), ...bytes(13, text(2, from)), ...bytes(14, text(2, to))]);

export function googleFlights(trip: { start: string; home: string; into: CityId; homeFrom: CityId; adults?: number }) {
  const { start, home, into, homeFrom, adults = 2 } = trip;
  const roundTrip = into === homeFrom;
  const body = [
    ...flight(start, 'YHZ', CITIES[into].airport),
    ...flight(home, CITIES[homeFrom].airport, 'YHZ'),
    ...bytes(8, Array<number>(adults).fill(1)),
    ...number(9, 1), // economy
    ...number(19, roundTrip ? 1 : 3), // 3 = multi-city
  ];
  const tfs = btoa(String.fromCharCode(...body)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `https://www.google.com/travel/flights/search?tfs=${tfs}&curr=CAD&hl=en&gl=ca`;
}

export const airbnb = (where: string, checkin: string, checkout: string) =>
  `https://www.airbnb.ca/s/${q(where)}/homes?checkin=${checkin}&checkout=${checkout}&adults=2`;

export const booking = (where: string, checkin: string, checkout: string) =>
  `https://www.booking.com/searchresults.html?ss=${q(where)}&checkin=${checkin}&checkout=${checkout}&group_adults=2&no_rooms=1&group_children=0&selected_currency=CAD`;

/** Opens the Maps app on a phone. */
export const mapsPlace = (name: string, address: string) => `https://www.google.com/maps/search/?api=1&query=${q(`${name}, ${address}`)}`;

/** A walking route through the day's stops, in order. Google allows nine stops between the ends. */
export function mapsRoute(stops: { lat: number; lng: number }[]) {
  if (stops.length < 2) return null;
  const at = (s: { lat: number; lng: number }) => `${s.lat},${s.lng}`;
  const middle = stops.slice(1, -1).slice(0, 9).map(at).join('|');
  return `https://www.google.com/maps/dir/?api=1&origin=${at(stops[0])}&destination=${at(stops[stops.length - 1])}${middle ? `&waypoints=${q(middle)}` : ''}&travelmode=walking`;
}
