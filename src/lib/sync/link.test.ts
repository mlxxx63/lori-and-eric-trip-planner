import { constants, deflateRawSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlanItem, Trip } from '../types';
import { events, places, refTitle } from '../data';
import { draftDay } from '../suggest';
import { buildDays } from '../trip';
import { packTrip, QR_LIMIT, refCode, unpackTrip } from './link';
import { mergeTrips } from './merge';
import { LIMITS } from './schema';
import { newItemId } from './share-code';

const item = (id: string, more: Partial<PlanItem> = {}): PlanItem => ({
  id,
  date: '2027-07-04',
  slot: 'evening',
  title: 'Večeře v Lokále 🍺',
  time: '19:00',
  note: 'Őszibarack, Gemütlichkeit, příští\nzastávka',
  refId: 'prague-lokal',
  costCad: 64.25,
  url: 'https://lokal-dlouha.ambi.cz/',
  order: 1798000000000,
  updatedAt: 1798000000000,
  deleted: false,
  ...more,
});
const trip: Trip = {
  v: 1,
  id: 'k3v9q2m7x4b8n1c5z0w6r2t9ha',
  route: { start: '2027-07-01', legs: [{ city: 'prague', nights: 5 }, { city: 'vienna', nights: 4 }], updatedAt: 4 },
  items: { a: item('a'), b: item('b', { date: '', time: null }) },
  stays: { prague: { name: 'Malá Strana flat', url: null, note: '', refId: null, updatedAt: 3, deleted: false } },
  checks: { passports: { on: true, updatedAt: 2 } },
};
const pack = (data: string | Buffer) => deflateRawSync(data).toString('base64url');

describe('a trip in a link', () => {
  it('arrives as it left, using only characters that are safe in a link', async () => {
    const packed = await packTrip(trip);
    expect(packed).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await unpackTrip(packed)).toEqual(trip);
  });

  it('survives being wrapped over several lines by an email', async () => {
    const packed = await packTrip(trip);
    expect(await unpackTrip(packed.replace(/.{60}/g, '$&\r\n '))).toEqual(trip);
  });

  it('says what was removed, without its details, so an earlier copy loses it too', async () => {
    const newer = {
      ...trip,
      items: { ...trip.items, b: item('b', { deleted: true, updatedAt: 1798000000005 }) },
      stays: { prague: { ...trip.stays.prague!, deleted: true, updatedAt: 9 } },
    };
    const packed = await packTrip(newer);
    const merged = mergeTrips(trip, (await unpackTrip(packed))!);
    expect(merged.items.a).toEqual(trip.items.a);
    expect(merged.items.b.deleted).toBe(true);
    expect(merged.stays.prague?.deleted).toBe(true);
    expect(JSON.stringify(await unpackTrip(packed)).split('Večeře')).toHaveLength(2);
  });

  it('keeps what they changed about something from the guide, and leaves out what they did not', async () => {
    const [plain, own] = places.filter((p) => p.officialUrl);
    const guide = {
      ...trip,
      items: {
        plain: item('plain', { refId: plain.id, title: plain.name, url: plain.officialUrl, costCad: 0, time: null, note: '' }),
        own: item('own', { refId: own.id, title: 'Our own words', url: null, costCad: null }),
        typed: item('typed', { refId: null, title: 'Call home', url: null, date: '2027-06-30' }),
      },
      stays: {
        vienna: { name: plain.name, url: plain.officialUrl, note: plain.address, refId: plain.id, updatedAt: 6, deleted: false },
        prague: { name: 'Malá Strana flat', url: null, note: '', refId: null, updatedAt: 7, deleted: false },
      },
    };
    expect(await unpackTrip(await packTrip(guide))).toEqual(guide);
  });

  it('fits in a code for a phone camera with two full weeks planned', async () => {
    const route = { start: '2027-07-01', legs: [{ city: 'budapest' as const, nights: 5 }, { city: 'vienna' as const, nights: 4 }, { city: 'prague' as const, nights: 4 }], updatedAt: 1798000000000 };
    const used = new Set<string>();
    let t = route.updatedAt;
    const items = buildDays(route).flatMap((day) => {
      t += 47_113;
      return draftDay(day, used).map(({ slot, ref }, i) => {
        used.add(ref.id);
        return item(newItemId(), { date: day.date, slot, refId: ref.id, title: refTitle(ref), url: ref.officialUrl, costCad: 20 + used.size * 3, time: null, note: '', order: t + i, updatedAt: t + i });
      });
    });
    const full = { ...trip, route, items: Object.fromEntries(items.map((i) => [i.id, i])), checks: {} };
    expect(items.length).toBeGreaterThan(40);
    const packed = await packTrip(full);
    expect(await unpackTrip(packed)).toEqual(full);
    // Leaves room for flights, hotels and notes of their own
    expect(packed.length).toBeLessThan(QR_LIMIT - 700);
  });

  it('gives every place and event its own code', () => {
    const ids = [...events, ...places].map((ref) => ref.id);
    expect(new Set(ids.map(refCode)).size).toBe(ids.length);
  });
});

describe('a bad link', () => {
  it('is null when any part of the end is missing', async () => {
    const packed = await packTrip(trip);
    for (const missing of [...Array(24).keys(), packed.length >> 1, packed.length - 2, packed.length - 1]) {
      expect(await unpackTrip(packed.slice(0, -1 - missing)), `${missing + 1} missing`).toBeNull();
    }
  });

  it('is null when it holds something else', async () => {
    const others = ['hello', '%%%', '\u{1F6C1}', pack(''), pack('not json'), pack('null'), pack('{}'), pack(JSON.stringify({ ...trip, id: 'x' }))];
    for (const s of others) expect(await unpackTrip(s), s).toBeNull();
  });

  it('is checked like any other trip', async () => {
    const evil = await packTrip({ ...trip, items: { a: item('a', { url: 'javascript:alert(1)' }), b: item('b', { slot: 'midnight' as 'evening' }) } });
    expect((await unpackTrip(evil))?.items).toEqual({ a: item('a', { url: null }) });
  });
});

describe('a link made to unpack to something enormous', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('is given up on early', async () => {
    let unpacked = 0;
    const Original = DecompressionStream;
    vi.stubGlobal('DecompressionStream', function (format: CompressionFormat) {
      const { writable, readable } = new Original(format);
      const count = new TransformStream<Uint8Array, Uint8Array>(
        {
          transform(chunk, controller) {
            unpacked += chunk.length;
            controller.enqueue(chunk);
          },
        },
        undefined,
        { highWaterMark: 0 },
      );
      return { writable, readable: readable.pipeThrough(count) };
    });
    const megabyte = deflateRawSync(Buffer.alloc(1024 * 1024), { finishFlush: constants.Z_SYNC_FLUSH });
    const bomb = Buffer.concat([...Array<Buffer>(500).fill(megabyte), deflateRawSync(Buffer.alloc(0))]).toString('base64url');
    expect(await unpackTrip(bomb)).toBeNull();
    expect(unpacked).toBeGreaterThan(LIMITS.bytes);
    expect(unpacked).toBeLessThan(LIMITS.bytes + 2 * 1024 * 1024);
  });
});
