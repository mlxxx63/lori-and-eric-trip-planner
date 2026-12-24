import { events, findRef, places, refTitle } from '../data';
import { addDays, daysBetween } from '../dates';
import { CITY_IDS, SLOTS, type CityId, type Trip } from '../types';
import { LIMITS, parseTrip } from './schema';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

const fromBase64Url = (s: string) =>
  Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));

/** Four letters that stand for a place or event in the guide. A test checks that no two share them. */
export function refCode(id: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36).slice(-4).padStart(4, '0');
}
const byCode = new Map([...events, ...places].map((ref) => [refCode(ref.id), ref]));

/** What an item from the guide starts out with. Only what differs from it has to travel. */
const usual = (refId: string | null) => {
  const ref = findRef(refId);
  return { title: ref ? refTitle(ref) : '', url: ref?.officialUrl ?? null, address: ref?.address ?? '' };
};

/** Removed things travel as a bare id, so they also disappear from a phone that got an earlier link. */
const REMOVED_AT_MOST = 30;

/** Numbers that go up in small steps, each written as the distance from the one before. */
const steps = (from: number, list: number[]) => list.map((n, i) => n - (list[i - 1] ?? from));

/** One list per field instead of one per item: like next to like squeezes far smaller. */
function squeeze({ id, route, items, stays, checks }: Trip) {
  const at = route.updatedAt;
  const all = Object.values(items).sort((a, b) => a.order - b.order);
  const live = all.filter((item) => !item.deleted);
  const same = live.map((item) => usual(item.refId));
  return [
    id,
    route.start,
    at,
    route.legs.map((leg) => [CITY_IDS.indexOf(leg.city), leg.nights]),
    live.map((item) => item.id).join(' '),
    live.map((item) => (findRef(item.refId) ? refCode(item.refId!) : (item.refId ?? ''))).join(' '),
    live.map((item) => SLOTS.indexOf(item.slot)).join(''),
    live.map((item) => (item.date ? daysBetween(route.start, item.date) : null)),
    steps(at, live.map((item) => item.order)),
    live.map((item) => item.updatedAt - item.order),
    live.map((item) => item.costCad),
    live.map((item, i) => (item.title === same[i].title ? 0 : item.title)),
    live.map((item, i) => (item.url === same[i].url ? 0 : item.url)),
    live.map((item) => item.time),
    live.map((item) => item.note),
    all.filter((item) => item.deleted).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, REMOVED_AT_MOST).map((item) => [item.id, item.updatedAt - at]),
    Object.entries(stays).map(([city, stay]) => {
      const head = [CITY_IDS.indexOf(city as CityId), stay.updatedAt - at];
      const same = usual(stay.refId);
      return stay.deleted ? head : [...head, stay.refId, stay.name === same.title ? 0 : stay.name, stay.url === same.url ? 0 : stay.url, stay.note === same.address ? 0 : stay.note];
    }),
    Object.entries(checks).map(([key, check]) => [key, Number(check.on), check.updatedAt - at]),
  ];
}

type Squeezed = [
  id: string,
  start: string,
  at: number,
  legs: [city: number, nights: number][],
  ids: string,
  refs: string,
  slots: string,
  days: (number | null)[],
  orders: number[],
  touched: number[],
  costs: (number | null)[],
  titles: (string | 0)[],
  urls: (string | null | 0)[],
  times: (string | null)[],
  notes: string[],
  removed: [id: string, touched: number][],
  stays: [city: number, touched: number, refId?: string | null, name?: string | 0, url?: string | null | 0, note?: string | 0][],
  checks: [key: string, on: 0 | 1, touched: number][],
];

/** Throws or returns nonsense when the lists are not ours. parseTrip has the last word either way. */
function restore([id, start, at, legs, ids, refs, slots, days, orders, touched, costs, titles, urls, times, notes, removed, stays, checks]: Squeezed): unknown {
  let order = at;
  const codes = refs.split(' ');
  const live = (ids ? ids.split(' ') : []).map((id, i) => {
    order += orders[i];
    const refId = codes[i].length === 4 ? (byCode.get(codes[i])?.id ?? null) : codes[i] || null;
    const day = days[i];
    return {
      id,
      date: day === null ? '' : addDays(start, day),
      slot: SLOTS[Number(slots[i])],
      title: titles[i] || usual(refId).title,
      time: times[i],
      note: notes[i],
      refId,
      costCad: costs[i],
      url: urls[i] === 0 ? usual(refId).url : urls[i],
      order,
      updatedAt: order + touched[i],
      deleted: false,
    };
  });
  const gone = removed.map(([id, touched]) => ({ id, date: '', slot: SLOTS[0], title: '', order: 0, updatedAt: at + touched, deleted: true }));
  return {
    v: 1,
    id,
    route: { start, legs: legs.map(([city, nights]) => ({ city: CITY_IDS[city], nights })), updatedAt: at },
    items: Object.fromEntries([...live, ...gone].map((item) => [item.id, item])),
    stays: Object.fromEntries(stays.map(([city, touched, refId = null, name, url = null, note = '']) => {
      const same = usual(refId);
      return [CITY_IDS[city], { name: name || same.title, url: url === 0 ? same.url : url, note: note === 0 ? same.address : note, refId, updatedAt: at + touched, deleted: name === undefined }];
    })),
    checks: Object.fromEntries(checks.map(([key, on, touched]) => [key, { on: on === 1, updatedAt: at + touched }])),
  };
}

/** Past this many letters the squares of a QR code get too fine for an older phone's camera. */
export const QR_LIMIT = 1_900;

/** The whole trip as text for a link, so it can reach a phone without a database. */
export async function packTrip(trip: Trip): Promise<string> {
  const packed = new Blob([JSON.stringify(squeeze(trip))]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return toBase64Url(new Uint8Array(await new Response(packed).arrayBuffer()));
}

/** null for anything that is not a complete, valid trip. */
export async function unpackTrip(s: string): Promise<Trip | null> {
  try {
    return parseTrip(restore(JSON.parse(await inflate(fromBase64Url(s))) as Squeezed));
  } catch {
    return null;
  }
}

async function inflate(bytes: Uint8Array): Promise<string> {
  // A tiny link can unpack to gigabytes. Small slices let the check below stop it early, where one
  // big piece might be unpacked in full before anyone gets to look.
  const slices = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 1024) controller.enqueue(new Uint8Array(bytes.subarray(i, i + 1024)));
      controller.close();
    },
  });
  const reader = slices.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > LIMITS.bytes) {
      await reader.cancel();
      throw new Error('Too large');
    }
    text += decoder.decode(value, { stream: true });
  }
}
