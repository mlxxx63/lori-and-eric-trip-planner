import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanItem, Trip } from '../types';
import { createSync } from './engine';
import { stampAfter } from './merge';
import { createRemote } from './remote';

const URL_NAME = 'NEXT_PUBLIC_SUPABASE_URL';
const KEY_NAME = 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY';

const trip = (more: Partial<Trip> = {}): Trip => ({
  v: 1,
  id: 'k3v9q2m7x4b8n1c5z0w6r2t9ha',
  route: { start: '2027-03-07', legs: [{ city: 'budapest', nights: 4 }], updatedAt: 1 },
  items: {},
  stays: {},
  checks: {},
  ...more,
});
const item = (id: string, updatedAt: number, note = ''): PlanItem => ({
  id, date: '', slot: 'morning', title: id, time: null, note, refId: null, costCad: null, url: null, order: 0, updatedAt, deleted: false,
});

type Fetch = (url: URL, init: RequestInit) => Promise<Response>;
const bodyOf = (init: RequestInit) => JSON.parse(new TextDecoder().decode(init.body as Uint8Array)) as Record<string, unknown>;

function connect(fetch: Fetch, key = 'sb_publishable_abc', url = 'https://project.supabase.co') {
  vi.stubEnv(URL_NAME, url);
  vi.stubEnv(KEY_NAME, key);
  const calls = vi.fn(fetch);
  vi.stubGlobal('fetch', calls);
  return { remote: createRemote()!, calls };
}
const answering = (...answers: unknown[]): Fetch => async () => Response.json(answers.shift());

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('createRemote', () => {
  it('is null until both settings are there', () => {
    for (const [url, key] of [['', ''], ['https://project.supabase.co', ''], ['', 'sb_publishable_abc']]) {
      vi.stubEnv(URL_NAME, url);
      vi.stubEnv(KEY_NAME, key);
      expect(createRemote()).toBeNull();
    }
  });

  it('sends a publishable key as apikey only, and an older anon key as a bearer token too', async () => {
    const modern = connect(answering(null));
    await modern.remote.load(trip().id);
    const headers = new Headers(modern.calls.mock.calls[0][1].headers);
    expect(headers.get('apikey')).toBe('sb_publishable_abc');
    expect(headers.has('authorization')).toBe(false);

    const legacy = connect(answering(null), 'eyJhbGciOi.eyJyb2xlIjoi.c2ln');
    await legacy.remote.load(trip().id);
    const older = new Headers(legacy.calls.mock.calls[0][1].headers);
    expect(older.get('apikey')).toBe('eyJhbGciOi.eyJyb2xlIjoi.c2ln');
    expect(older.get('authorization')).toBe('Bearer eyJhbGciOi.eyJyb2xlIjoi.c2ln');
  });

  it('keeps the secret code out of the address, where servers would log it', async () => {
    const { remote, calls } = connect(answering(null), undefined, 'https://project.supabase.co/');
    await remote.load(trip().id);
    const [url, init] = calls.mock.calls[0];
    expect(String(url)).toBe('https://project.supabase.co/rest/v1/rpc/trip_planner_load');
    expect(init.method).toBe('POST');
    expect(bodyOf(init)).toEqual({ p_id: trip().id });
  });

  it('lets a save outlive the page, except when browsers would refuse one that large', async () => {
    const { remote, calls } = connect(answering({ status: 'saved', version: 1 }, { status: 'saved', version: 2 }));
    await remote.save(trip(), null);
    // Two bytes per letter, so this is over the limit in bytes but not in characters.
    const long = Object.fromEntries(Array.from({ length: 20 }, (_, n) => [`i${n}`, item(`i${n}`, 1, 'é'.repeat(1800))]));
    await remote.save(trip({ items: long }), 1);
    expect(calls.mock.calls.map(([, init]) => init.keepalive)).toEqual([true, false]);
  });

  it('fails on an error answer and on a stored trip nobody can read', async () => {
    const refused = connect(async () => Response.json({ message: 'no' }, { status: 400 }));
    await expect(refused.remote.load(trip().id)).rejects.toThrow('trip_planner_load answered 400');
    const broken = connect(answering({ data: { v: 9 }, version: 4 }, { status: 'conflict', data: [], version: 4 }));
    await expect(broken.remote.load(trip().id)).rejects.toThrow('cannot be read');
    await expect(broken.remote.save(trip(), 3)).rejects.toThrow('cannot be read');
  });

  it('trusts the code it asked for, not the one written inside the trip', async () => {
    const { remote } = connect(answering({ data: trip({ id: 'p7d4f8s1g5h2j6k9m3n0q4r8vb' }), version: 1 }));
    expect((await remote.load(trip().id))?.trip.id).toBe(trip().id);
  });
});

describe('with the real SQL functions', () => {
  const db = new PGlite();

  /** What PostgREST does with a call: match the body's keys to a function's parameters and run it as anon. */
  const postgrest: Fetch = async (url, init) => {
    const name = url.pathname.replace('/rest/v1/rpc/', '');
    const args = bodyOf(init);
    const found = await db.query<{ params: string }>('select pg_get_function_arguments(oid) as params from pg_proc where proname = $1', [name]);
    const params = found.rows[0]?.params ?? '';
    const names = params.split(', ').map((param) => param.split(' ')[0]);
    if (names.sort().join() !== Object.keys(args).sort().join()) return Response.json({ code: 'PGRST202' }, { status: 404 });
    try {
      const call = names.map((n) => `${n} => a.${n}`).join(', ');
      const { rows } = await db.query<{ answer: unknown }>(
        `select public.${name}(${call}) as answer from json_to_record($1::text::json) as a(${params})`,
        [JSON.stringify(args)],
      );
      return Response.json(rows[0].answer);
    } catch (error) {
      return Response.json({ message: String(error) }, { status: 400 });
    }
  };

  beforeAll(async () => {
    await db.exec('create role anon nologin; create role authenticated nologin;');
    await db.exec(readFileSync(new URL('../../../supabase/migrations/20261224000000_trip_planner.sql', import.meta.url), 'utf8'));
  }, 60_000);
  beforeEach(async () => {
    await db.exec('reset role; truncate public.trip_planner_trips; set role anon;');
  });
  afterAll(() => db.close());

  it('loads, saves, and hands back the newer trip on a conflict', async () => {
    const { remote } = connect(postgrest);
    expect(await remote.load(trip().id)).toBeNull();
    expect(await remote.save(trip(), null)).toEqual({ status: 'saved', version: 1 });
    const second = trip({ items: { baths: item('baths', 2, 'Széchenyi 🛁') } });
    expect(await remote.save(second, 1)).toEqual({ status: 'saved', version: 2 });
    expect(await remote.save(trip(), 1)).toEqual({ status: 'conflict', trip: second, version: 2 });
    expect(await remote.save(trip(), null)).toEqual({ status: 'conflict', trip: second, version: 2 });
    expect(await remote.load(trip().id)).toEqual({ trip: second, version: 2 });
  });

  it('stores the trip again when its row was removed from the database', async () => {
    const { remote } = connect(postgrest);
    expect(await remote.save(trip(), 7)).toEqual({ status: 'saved', version: 1 });
    expect(await remote.load(trip().id)).toEqual({ trip: trip(), version: 1 });
  });

  it('carries the edits of two devices to each other', { timeout: 60_000 }, async () => {
    const { remote } = connect(postgrest);
    // The engine's own clock, 100 times faster.
    const timers = { setTimeout: ((run: () => void, ms: number) => setTimeout(run, ms / 100)) as typeof setTimeout, clearTimeout };
    const open = () => {
      const page = { trip: trip() };
      const sync = createSync({ remote, read: () => page.trip, write: (next) => void (page.trip = next), timers });
      const put = (id: string, note: string) => {
        page.trip = { ...page.trip, items: { ...page.trip.items, [id]: item(id, stampAfter(page.trip), note) } };
        sync.changed();
      };
      sync.start();
      return { page, sync, put };
    };
    const [laptop, phone] = [open(), open()];
    try {
      laptop.put('baths', 'from the laptop');
      phone.put('opera', 'from the phone');
      const both = () => {
        for (const { page, sync } of [laptop, phone]) {
          expect(Object.keys(page.trip.items).sort()).toEqual(['baths', 'opera']);
          expect(sync.status()).toBe('saved');
        }
      };
      await vi.waitFor(both, 15_000);
      phone.put('baths', 'changed on the phone');
      await vi.waitFor(() => expect(laptop.page.trip.items.baths.note).toBe('changed on the phone'), 15_000);
      await vi.waitFor(both, 15_000);
      expect(laptop.page.trip).toEqual(phone.page.trip);
    } finally {
      laptop.sync.stop();
      phone.sync.stop();
    }
  });
});
