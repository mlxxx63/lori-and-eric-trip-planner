import { afterEach, describe, expect, it, vi } from 'vitest';
import { CITY_IDS, SLOTS, type PlanItem, type Trip } from '../types';
import { mergeTrips, same, stampAfter } from './merge';

const ID = 'k3v9q2m7x4b8n1c5z0w6r2t9ha';

const item = (id: string, updatedAt: number, more: Partial<PlanItem> = {}): PlanItem => ({
  id,
  date: '2027-03-09',
  slot: 'morning',
  title: id,
  time: null,
  note: '',
  refId: null,
  costCad: null,
  url: null,
  order: 0,
  updatedAt,
  deleted: false,
  ...more,
});
const trip = (more: Partial<Trip> = {}): Trip => ({
  v: 1,
  id: ID,
  route: { start: '2027-03-07', legs: [{ city: 'vienna', nights: 3 }], updatedAt: 1 },
  items: {},
  stays: {},
  checks: {},
  ...more,
});

let seed = 2027;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];

/** Few ids, stamps and texts on purpose, so copies keep colliding on the same record and often tie. */
function someTrip(): Trip {
  const stamp = () => Math.floor(random() * 4);
  const maybe = <K extends string, V>(keys: readonly K[], make: (key: K) => V) =>
    Object.fromEntries(keys.filter(() => random() < 0.6).map((k) => [k, make(k)])) as Partial<Record<K, V>>;
  return trip({
    route: { start: pick(['2027-03-07', '2027-07-01']), legs: [{ city: pick(CITY_IDS), nights: pick([2, 3]) }], updatedAt: stamp() },
    items: maybe(['a', 'b', 'c', 'd'], (id) => item(id, stamp(), { title: pick(['x', 'y']), slot: pick(SLOTS), deleted: random() < 0.3 })) as Trip['items'],
    stays: maybe(CITY_IDS, () => ({ name: pick(['Hotel', 'Flat']), url: null, note: '', refId: null, updatedAt: stamp(), deleted: random() < 0.3 })),
    checks: maybe(['passport', 'adapter'], () => ({ on: random() < 0.5, updatedAt: stamp() })) as Trip['checks'],
  });
}

/** The same trip with every object's keys the other way round, as after a trip through Postgres. */
const reordered = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value), (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v,
  );

const sorted = (value: unknown): unknown =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])
    : Array.isArray(value) ? value.map(sorted) : value;

describe('mergeTrips', () => {
  it('gives the same trip in any order, any grouping and any number of times', () => {
    for (let n = 0; n < 500; n++) {
      const [a, b, c] = [someTrip(), someTrip(), someTrip()];
      const ab = mergeTrips(a, b);
      expect(mergeTrips(b, a)).toEqual(ab);
      expect(mergeTrips(reordered(b), reordered(a))).toEqual(ab);
      expect(mergeTrips(a, mergeTrips(b, c))).toEqual(mergeTrips(ab, c));
      expect(mergeTrips(a, a)).toEqual(a);
      expect(mergeTrips(ab, b)).toEqual(ab);
      expect(mergeTrips(ab, a)).toEqual(ab);
    }
  });

  it('always keeps the latest version of every record, and nothing that nobody wrote', () => {
    for (let n = 0; n < 200; n++) {
      const copies = [someTrip(), someTrip()];
      const before = structuredClone(copies);
      const merged = mergeTrips(copies[0], copies[1]);
      for (const part of ['items', 'stays', 'checks'] as const) {
        const written = copies.map((copy) => copy[part] as Record<string, { updatedAt: number }>);
        const kept = merged[part] as Record<string, { updatedAt: number }>;
        expect(new Set(Object.keys(kept))).toEqual(new Set(written.flatMap(Object.keys)));
        for (const [id, record] of Object.entries(kept)) {
          const versions = written.flatMap((w) => (w[id] ? [w[id]] : []));
          expect(versions).toContain(record);
          expect(record.updatedAt).toBe(Math.max(...versions.map((v) => v.updatedAt)));
        }
      }
      expect(copies).toEqual(before);
    }
  });

  it('keeps both when two people change different things', () => {
    const start = trip({ items: { baths: item('baths', 1), opera: item('opera', 1) } });
    const lori = { ...start, items: { ...start.items, baths: item('baths', 5, { note: 'towels' }) } };
    const eric = { ...start, items: { ...start.items, cafe: item('cafe', 4) }, route: { ...start.route, start: '2027-07-01', updatedAt: 6 } };
    const merged = mergeTrips(lori, eric);
    expect(merged.items).toEqual({ baths: lori.items.baths, opera: start.items.opera, cafe: eric.items.cafe });
    expect(merged.route).toEqual(eric.route);
  });

  it('treats a removal like any other write', () => {
    const removed = trip({ items: { baths: item('baths', 5, { deleted: true }) } });
    expect(mergeTrips(removed, trip({ items: { baths: item('baths', 4) } })).items.baths.deleted).toBe(true);
    expect(mergeTrips(removed, trip({ items: { baths: item('baths', 6) } })).items.baths.deleted).toBe(false);
  });
});

describe('same', () => {
  it('ignores the order of keys and nothing else', () => {
    for (let n = 0; n < 200; n++) {
      const [a, b] = [someTrip(), someTrip()];
      expect(same(a, reordered(a))).toBe(true);
      expect(same(a, b)).toBe(JSON.stringify(sorted(a)) === JSON.stringify(sorted(b)));
    }
    const different = [[1, '1'], [null, {}], [undefined, null], [[1, 2], [2, 1]], [{ a: undefined, b: 1 }, { b: 1, c: 2 }], [{ a: 1 }, { a: 1, b: 2 }]];
    for (const [a, b] of different) expect([same(a, b), same(b, a)], JSON.stringify([a, b])).toEqual([false, false]);
  });
});

describe('stampAfter', () => {
  afterEach(() => void vi.useRealTimers());

  it('is the time now, unless the trip already holds something later', () => {
    vi.useFakeTimers({ now: 1000 });
    expect(stampAfter(null)).toBe(1000);
    expect(stampAfter(trip())).toBe(1000);
    expect(stampAfter(trip({ items: { a: item('a', 5000) } }))).toBe(5001);
    expect(stampAfter(trip({ stays: { prague: { name: '', url: null, note: '', refId: null, updatedAt: 6000, deleted: true } } }))).toBe(6001);
    expect(stampAfter(trip({ checks: { a: { on: true, updatedAt: 7000 } } }))).toBe(7001);
    expect(stampAfter(trip({ route: { ...trip().route, updatedAt: 8000 } }))).toBe(8001);
  });
});
