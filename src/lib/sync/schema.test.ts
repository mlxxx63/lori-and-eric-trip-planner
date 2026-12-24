import { describe, expect, it } from 'vitest';
import type { PlanItem, StayChoice, Trip } from '../types';
import { LIMITS, parseTrip } from './schema';

const ID = 'k3v9q2m7x4b8n1c5z0w6r2t9ha';

const item = (id: string, more: Partial<PlanItem> = {}): PlanItem => ({
  id,
  date: '2027-03-09',
  slot: 'morning',
  title: 'Széchenyi Baths',
  time: '09:30',
  note: 'Bring towels 🛁',
  refId: 'budapest-szechenyi',
  costCad: 88.5,
  url: 'https://www.szechenyibath.hu/',
  order: 1798000000000,
  updatedAt: 1798000000000,
  deleted: false,
  ...more,
});
const stay = (more: Partial<StayChoice> = {}): StayChoice => ({
  name: 'Hotel Moments',
  url: null,
  note: '',
  refId: null,
  updatedAt: 5,
  deleted: false,
  ...more,
});
const trip = (more: Partial<Trip> = {}): Trip => ({
  v: 1,
  id: ID,
  route: {
    start: '2027-03-07',
    legs: [
      { city: 'budapest', nights: 4 },
      { city: 'vienna', nights: 3 },
      { city: 'prague', nights: 4 },
    ],
    updatedAt: 3,
  },
  items: { a: item('a'), gone: item('gone', { deleted: true }), idea: item('idea', { date: '' }) },
  stays: { budapest: stay() },
  checks: { passports: { on: true, updatedAt: 9 } },
  ...more,
});

/** Puts one item with odd fields next to a good one and returns what became of it. */
const parsedItem = (odd: Record<string, unknown>) => {
  const parsed = parseTrip({ ...trip(), items: { good: item('good'), odd: { ...item('odd'), ...odd } } });
  expect(parsed?.items.good).toEqual(item('good'));
  return parsed?.items.odd;
};

describe('a whole trip', () => {
  it('comes through unchanged', () => {
    expect(parseTrip(trip())).toEqual(trip());
    expect(parseTrip(JSON.parse(JSON.stringify(trip())))).toEqual(trip());
  });

  it('loses keys it should not have', () => {
    const extra = { evil: '<script>' };
    const parsed = parseTrip({
      ...trip({ items: { a: { ...item('a'), ...extra } }, stays: { prague: { ...stay(), ...extra } } }),
      ...extra,
      route: { ...trip().route, ...extra, legs: [{ city: 'vienna', nights: 2, ...extra }] },
    });
    expect(JSON.stringify(parsed)).not.toContain('evil');
    expect(parsed?.route.legs).toEqual([{ city: 'vienna', nights: 2 }]);
  });

  it.each([
    ['nothing', null],
    ['a missing value', undefined],
    ['text', 'trip'],
    ['a list', [trip()]],
    ['an empty object', {}],
    ['a newer format', { ...trip(), v: 2 }],
    ['no code', { ...trip(), id: undefined }],
    ['a short code', { ...trip(), id: 'abc' }],
    ['a path as its code', { ...trip(), id: '../../../../etc/passwd-----' }],
    ['no route', { ...trip(), route: undefined }],
  ])('is null for %s', (_, value) => {
    expect(parseTrip(value)).toBeNull();
  });

  it.each([
    ['a day that does not exist', { start: '2027-02-29' }],
    ['a date in another format', { start: '7 March 2027' }],
    ['a year far away', { start: '9999-12-31' }],
    ['no cities', { legs: [] }],
    ['an unknown city', { legs: [{ city: 'paris', nights: 2 }] }],
    ['a city twice', { legs: [{ city: 'vienna', nights: 2 }, { city: 'vienna', nights: 3 }] }],
    ['four legs', { legs: ['vienna', 'prague', 'budapest', 'vienna'].map((city) => ({ city, nights: 1 })) }],
    ['no nights', { legs: [{ city: 'vienna', nights: 0 }] }],
    ['too many nights', { legs: [{ city: 'vienna', nights: 22 }] }],
    ['half a night', { legs: [{ city: 'vienna', nights: 1.5 }] }],
    ['a stamp no edit could beat', { updatedAt: Number.MAX_SAFE_INTEGER }],
  ])('is null for a route with %s', (_, route) => {
    expect(parseTrip({ ...trip(), route: { ...trip().route, ...route } })).toBeNull();
  });

  it('survives lists that are missing or nonsense', () => {
    const bare = { v: 1, id: ID, route: trip().route };
    const empty = { ...bare, items: {}, stays: {}, checks: {} };
    expect(parseTrip(bare)).toEqual(empty);
    expect(parseTrip({ ...bare, items: 'x', stays: [1, null], checks: 7 })).toEqual(empty);
  });
});

describe('one bad record', () => {
  it.each([
    ['an impossible date', { date: '2027-02-30' }],
    ['an unknown slot', { slot: 'midnight' }],
    ['no title', { title: undefined }],
    ['a title that is not text', { title: { html: 'x' } }],
    ['no stamp', { updatedAt: undefined }],
    ['an endless stamp', { updatedAt: Infinity }],
    ['a stamp as text', { updatedAt: '5' }],
    ['an unclear removal', { deleted: 'no' }],
    ['an id that is not its key', { id: 'someone-else' }],
  ])('is dropped alone: an item with %s', (_, odd) => {
    expect(parsedItem(odd)).toBeUndefined();
  });

  it('is dropped alone when it is not a record at all', () => {
    for (const junk of [null, 5, 'x', [], [item('odd')]]) {
      expect(parseTrip({ ...trip(), items: { odd: junk, good: item('good') } })?.items).toEqual({ good: item('good') });
    }
  });

  it('is dropped alone among stays and checks', () => {
    const parsed = parseTrip({
      ...trip(),
      stays: { budapest: { name: 5 }, vienna: stay(), paris: stay() },
      checks: { a: { on: 'yes', updatedAt: 1 }, b: { on: false, updatedAt: 1 }, c: null },
    });
    expect(parsed?.stays).toEqual({ vienna: stay() });
    expect(parsed?.checks).toEqual({ b: { on: false, updatedAt: 1 } });
  });

  it('cannot reach an object prototype', () => {
    const json = JSON.stringify(trip()).replace('"gone":', '"__proto__":').replace('"passports":', '"__proto__":');
    const parsed = parseTrip(JSON.parse(json));
    expect(Object.keys(parsed!.items)).toEqual(['a', 'idea']);
    expect(Object.keys(parsed!.checks)).toEqual([]);
    expect(Object.getPrototypeOf(parsed!.items)).toBe(Object.prototype);
  });
});

describe('fields that are not worth losing an item for', () => {
  it.each([
    ['javascript:alert(1)', null],
    ['JaVaScRiPt:alert(1)', null],
    [' java\nscript:alert(1)', null],
    ['data:text/html,<script>alert(1)</script>', null],
    ['file:///etc/passwd', null],
    ['//evil.example', null],
    ['www.booking.com', null],
    ['', null],
    [42, null],
    [undefined, null],
    [`https://a.example/${'x'.repeat(LIMITS.url)}`, null],
    [`https://a.example/${'é'.repeat(LIMITS.url / 2)}`, null],
    ['http://a.example/x?y=1#z', 'http://a.example/x?y=1#z'],
    ['https://a.example/\0x', 'https://a.example/%00x'],
  ])('a url of %j becomes %j', (url, expected) => {
    expect(parsedItem({ url })?.url).toBe(expected);
    const stays = parseTrip({ ...trip(), stays: { vienna: { ...stay(), url } } })?.stays;
    expect(stays).toEqual({ vienna: stay({ url: expected }) });
  });

  it.each([
    ['time', '24:00', null],
    ['time', '9:30', null],
    ['time', '23:59', '23:59'],
    ['costCad', -5, null],
    ['costCad', '12', null],
    ['costCad', Infinity, null],
    ['costCad', 0, 0],
    ['refId', { a: 1 }, null],
    ['note', 7, ''],
    ['order', 'first', 0],
  ])('%s of %j becomes %j', (field, value, expected) => {
    expect(parsedItem({ [field]: value })).toEqual(item('odd', { [field]: expected }));
  });

  it('cuts long text without leaving half an emoji, and removes what Postgres refuses', () => {
    const cut = parsedItem({ title: `${'x'.repeat(LIMITS.title - 1)}🛁🛁`, note: 'n'.repeat(1_000_000) });
    expect(cut?.title).toBe('x'.repeat(LIMITS.title - 1));
    expect(cut?.note).toBe('n'.repeat(LIMITS.note));
    expect(parsedItem({ title: 'a\0b\ud83dc\udec1d 🛁', note: 'two\nlines' })).toEqual(
      item('odd', { title: 'abcd 🛁', note: 'two\nlines' }),
    );
  });
});

it('keeps live items over removal markers, and new edits over old ones, when there are too many', () => {
  const items: Record<string, PlanItem> = {};
  for (let n = 0; n < LIMITS.items; n++) items[`live${n}`] = item(`live${n}`, { updatedAt: 1000 + n });
  for (let n = 0; n < 50; n++) items[`gone${n}`] = item(`gone${n}`, { updatedAt: 9000 + n, deleted: true });
  const checks = Object.fromEntries(Array.from({ length: LIMITS.checks + 5 }, (_, n) => [`c${n}`, { on: true, updatedAt: n }]));

  const full = parseTrip({ ...trip(), items, checks })!;
  expect(Object.values(full.items).filter((i) => !i.deleted)).toHaveLength(LIMITS.items);
  expect(Object.keys(full.checks)).toHaveLength(LIMITS.checks);
  expect(full.checks.c4).toBeUndefined();

  delete items.live0;
  const newest = Object.values(parseTrip({ ...trip(), items })!.items).filter((i) => i.deleted);
  expect(newest.map((i) => i.id)).toEqual(['gone49']);
});

it('never throws, and parsing twice changes nothing, whatever the input', () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const keys = ['', '\0', '\ud83d', '__proto__', 'constructor', 'x'.repeat(200)];
  const junk = [null, undefined, true, -1, 0.5, 1e308, NaN, '', 'x', '\0', '\ud83d', '🛁'.repeat(1500), '2027-13-01', 'https://é.example/ü?q=ő', 'javascript:1', [], [[]], {}, { __proto__: null }, 8.64e15];
  /** Copies a value while swapping some of its parts for junk. */
  const spoil = (value: unknown): unknown => {
    if (random() < 0.06) return pick(junk);
    if (Array.isArray(value)) return value.map(spoil);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [random() < 0.02 ? pick(keys) : k, spoil(v)]));
  };

  let survived = 0;
  for (let n = 0; n < 500; n++) {
    const parsed = parseTrip(spoil(trip()));
    if (!parsed) continue;
    survived += 1;
    expect(parseTrip(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
  }
  expect(survived).toBeGreaterThan(100);
});
