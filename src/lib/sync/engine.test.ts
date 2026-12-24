import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanItem, Trip } from '../types';
import { createSync, type SyncStatus } from './engine';
import { mergeTrips, stampAfter } from './merge';
import type { RemoteStore } from './remote';
import { parseTrip } from './schema';

const ID = 'k3v9q2m7x4b8n1c5z0w6r2t9ha';
const OTHER_ID = 'p7d4f8s1g5h2j6k9m3n0q4r8vb';
const MINUTE = 60_000;

const newTrip = (id = ID): Trip => ({
  v: 1,
  id,
  route: { start: '2027-03-07', legs: [{ city: 'budapest', nights: 4 }, { city: 'prague', nights: 4 }], updatedAt: 1 },
  items: {},
  stays: {},
  checks: {},
});

/** Behaves like the two SQL functions, which have their own tests. */
class Database {
  rows = new Map<string, { json: string; version: number }>();

  load(id: string) {
    const row = this.rows.get(id);
    return row ? { trip: parseTrip(JSON.parse(row.json))!, version: row.version } : null;
  }
  save(json: string, base: number | null) {
    const { id } = JSON.parse(json) as Trip;
    const row = this.rows.get(id);
    if (row && row.version !== base) return { status: 'conflict' as const, ...this.load(id)! };
    const version = (row?.version ?? 0) + 1;
    this.rows.set(id, { json, version });
    return { status: 'saved' as const, version };
  }
}

/** One browser page showing the trip, with a connection that can be slow, down, or lose an answer. */
function openPage(db: Database, saved: Trip | null, { clock = 0 } = {}) {
  const line = { up: true, ms: 100, loseAnswers: false };
  const calls: { what: 'load' | 'save'; at: number }[] = [];
  let alive = true;

  const wire = () => new Promise<void>((done, fail) => setTimeout(() => (line.up ? done() : fail(new TypeError('Failed to fetch'))), line.ms));
  async function request<T>(what: 'load' | 'save', onServer: () => T): Promise<T> {
    calls.push({ what, at: Date.now() });
    await wire();
    const answer = onServer();
    await wire();
    if (line.loseAnswers) throw new TypeError('Failed to fetch');
    return alive ? answer : new Promise<never>(() => {});
  }
  const remote: RemoteStore = {
    load: (id) => request('load', () => db.load(id)),
    save(trip, base) {
      const json = JSON.stringify(trip);
      return request('save', () => db.save(json, base));
    },
  };

  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
  const win = new EventTarget();
  const page = {
    trip: saved,
    written: 0,
    statuses: [] as SyncStatus[],
    line,
    calls,
    did: (what: 'load' | 'save') => calls.filter((call) => call.what === what).length,
    /** Any change to the trip, stamped by this device's own clock. */
    change(make: (trip: Trip, updatedAt: number) => Trip) {
      const now = Date.now();
      vi.setSystemTime(now + clock);
      page.trip = make(page.trip!, stampAfter(page.trip));
      vi.setSystemTime(now);
      sync.changed();
    },
    put(id: string, more: Partial<PlanItem> = {}) {
      page.change((trip, updatedAt) => {
        const blank = { id, date: '', slot: 'morning', title: id, time: null, note: '', refId: null, costCad: null, url: null, order: 0, deleted: false } as const;
        return { ...trip, items: { ...trip.items, [id]: { ...blank, ...trip.items[id], ...more, updatedAt } } };
      });
    },
    hide() {
      doc.visibilityState = 'hidden';
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    show() {
      doc.visibilityState = 'visible';
      doc.dispatchEvent(new Event('visibilitychange'));
      page.focus();
    },
    focus: () => win.dispatchEvent(new Event('focus')),
    online: () => win.dispatchEvent(new Event('online')),
    leave: () => win.dispatchEvent(new Event('pagehide')),
    /** The page is gone: requests already sent still arrive, but nothing here runs any more. */
    close() {
      page.leave();
      page.hide();
      alive = false;
    },
  };
  const sync = createSync({
    remote,
    read: () => page.trip,
    write(trip) {
      page.trip = trip;
      page.written += 1;
    },
    onStatus: (status) => page.statuses.push(status),
    timers: { setTimeout: ((run: () => void, ms: number) => setTimeout(() => alive && run(), ms)) as typeof setTimeout, clearTimeout },
    doc,
    win,
  });
  sync.start();
  return Object.assign(page, { sync });
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
let db: Database;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00Z') });
  db = new Database();
});
afterEach(() => void vi.useRealTimers());

describe('one device', () => {
  it('without a database keeps the trip on this device and does nothing else', async () => {
    const statuses: SyncStatus[] = [];
    const write = vi.fn();
    const sync = createSync({ remote: null, read: () => newTrip(), write, onStatus: (s) => statuses.push(s) });
    sync.start();
    sync.changed();
    await pass(MINUTE);
    expect(statuses).toEqual(['device-only']);
    expect(sync.status()).toBe('device-only');
    expect(write).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    sync.stop();
  });

  it('asks for nothing until there is a trip', async () => {
    const page = openPage(db, null);
    await pass(5 * MINUTE);
    expect(page.calls).toEqual([]);
    page.trip = newTrip();
    page.sync.changed();
    await pass(2000);
    expect(db.load(ID)?.trip).toEqual(newTrip());
  });

  it('saves a new trip once, then never writes the same trip again', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    expect(page.calls.map((c) => c.what)).toEqual(['load', 'save']);
    expect(page.statuses).toEqual(['saving', 'saved']);
    expect(db.load(ID)).toEqual({ trip: page.trip, version: 1 });
    await pass(10 * MINUTE);
    expect(page.did('save')).toBe(1);
    expect(page.written).toBe(0);
    expect(page.statuses).toEqual(['saving', 'saved']);
  });

  it('waits for a pause of 1.2 seconds, then saves everything once', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    for (const note of ['b', 'br', 'bring', 'bring towels']) {
      page.put('baths', { note });
      await pass(1000);
    }
    expect(page.did('save')).toBe(1);
    expect(page.sync.status()).toBe('saving');
    await pass(500);
    expect(page.did('save')).toBe(2);
    expect(db.load(ID)?.trip.items.baths.note).toBe('bring towels');
    expect(page.sync.status()).toBe('saved');
  });

  it('looks every 15 seconds while visible, and at once on return, on focus and when back online', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    const looks = () => page.did('load');
    const before = looks();
    await pass(MINUTE + 1000);
    expect(looks() - before).toBe(4);

    page.hide();
    const hidden = looks();
    await pass(10 * MINUTE);
    expect(looks()).toBe(hidden);

    page.show();
    expect(looks()).toBe(hidden + 1);
    await pass(1000);
    page.online();
    expect(looks()).toBe(hidden + 2);
    await pass(1000);
    page.focus();
    expect(looks()).toBe(hidden + 3);

    page.hide(); // while that look is still on its way
    await pass(10 * MINUTE);
    expect(looks()).toBe(hidden + 3);
  });

  it('keeps an edit made while a save is on its way', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    page.line.ms = 2000;
    page.put('baths', { note: 'first' });
    await pass(1300);
    expect(page.did('save')).toBe(2);
    page.put('baths', { note: 'second' });
    page.put('opera');
    await pass(3000);
    page.put('cafe');
    await pass(15_000);
    expect(Object.keys(page.trip!.items).sort()).toEqual(['baths', 'cafe', 'opera']);
    expect(page.trip!.items.baths.note).toBe('second');
    expect(db.load(ID)?.trip).toEqual(page.trip);
    expect(page.written).toBe(0);
    // Not "saved" for a moment in between, while the later edits were still only here.
    expect(page.statuses).toEqual(['saving', 'saved', 'saving', 'saved']);
  });

  it('keeps an edit made while it is looking', async () => {
    openPage(db, newTrip()).put('opera');
    await pass(3000);
    const page = openPage(db, newTrip());
    page.line.ms = 1500;
    await pass(1000);
    page.put('baths');
    await pass(10_000);
    expect(Object.keys(page.trip!.items).sort()).toEqual(['baths', 'opera']);
    expect(db.load(ID)?.trip).toEqual(page.trip);
  });

  it('says offline, waits longer after each failure, and recovers at once when back online', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    page.line.up = false;
    page.put('baths');
    await pass(1300);
    expect(page.sync.status()).toBe('offline');
    const from = page.calls.length - 1;
    await pass(4 * MINUTE);
    const at = page.calls.slice(from).map((call) => call.at);
    expect(at.slice(1).map((t, i) => Math.round((t - at[i]) / 1000))).toEqual([2, 4, 8, 16, 32, 60, 60]);

    page.put('opera');
    expect(page.statuses).toEqual(['saving', 'saved', 'saving', 'offline']);
    page.line.up = true;
    page.online();
    await pass(300);
    expect(page.sync.status()).toBe('saved');
    expect(Object.keys(db.load(ID)!.trip.items).sort()).toEqual(['baths', 'opera']);
  });

  it('tries again within seconds when the connection returns while a request is stuck', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    page.line.up = false;
    page.put('baths');
    await pass(3 * MINUTE);
    page.line.ms = 10_000;
    page.put('opera');
    await pass(2000);
    page.online();
    await pass(9500);
    Object.assign(page.line, { up: true, ms: 100 });
    await pass(3000);
    expect(page.sync.status()).toBe('saved');
  });

  it('does not save twice when the answer to a save gets lost', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    page.line.loseAnswers = true;
    page.put('baths');
    await pass(1500);
    expect(page.sync.status()).toBe('offline');
    page.line.loseAnswers = false;
    await pass(5000);
    expect(page.sync.status()).toBe('saved');
    expect(db.load(ID)).toEqual({ trip: page.trip, version: 2 });
    expect(page.written).toBe(0);
    const looks = page.did('load');
    await pass(MINUTE);
    expect(page.did('load') - looks).toBe(4); // back to every 15 seconds
  });

  it('sends the last edit when the page closes, even in the middle of a look', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    page.put('baths');
    page.close();
    await pass(1000);
    expect(db.load(ID)?.trip.items.baths).toBeDefined();

    const again = openPage(db, page.trip);
    again.put('opera');
    expect(again.calls.map((c) => c.what)).toEqual(['load']);
    again.close();
    expect(again.did('save')).toBe(1);

    const third = openPage(db, again.trip);
    await pass(1000);
    expect(Object.keys(db.load(ID)!.trip.items).sort()).toEqual(['baths', 'opera']);
    expect(third.sync.status()).toBe('saved');
  });

  it('sends an edit at once when the phone is put away', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    page.put('baths');
    page.hide();
    expect(page.did('save')).toBe(2);
  });

  it('is silent after stop, which still sends the last edit, and can start again', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    page.put('baths');
    page.sync.stop();
    const [calls, statuses] = [page.calls.length, page.statuses.length];
    openPage(db, db.load(ID)!.trip).put('opera');
    page.show();
    page.online();
    page.leave();
    page.sync.changed();
    await pass(MINUTE);
    expect(Object.keys(db.load(ID)!.trip.items).sort()).toEqual(['baths', 'opera']);
    expect([page.calls.length, page.statuses.length, page.written]).toEqual([calls, statuses, 0]);

    page.sync.start();
    page.sync.stop(); // while the first look is still on its way
    await pass(MINUTE);
    expect(page.written).toBe(0);

    page.sync.start();
    page.sync.start();
    await pass(1000);
    expect(Object.keys(page.trip!.items).sort()).toEqual(['baths', 'opera']);
    expect(page.statuses.slice(statuses)).toEqual(['saving', 'saving', 'saved']);
  });

  it('stores the trip again when its row disappears from the database', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    db.rows.clear();
    await pass(16_000);
    expect(db.load(ID)).toEqual({ trip: page.trip, version: 1 });
  });

  it('drops the answer for a trip that is no longer open', async () => {
    openPage(db, newTrip()).put('old');
    await pass(3000);
    const page = openPage(db, newTrip());
    await pass(50);
    page.trip = newTrip(OTHER_ID);
    page.sync.changed();
    await pass(5000);
    expect(page.trip).toEqual(newTrip(OTHER_ID));
    expect(db.load(OTHER_ID)?.trip).toEqual(newTrip(OTHER_ID));
    expect(Object.keys(db.load(ID)!.trip.items)).toEqual(['old']);
  });

  it('puts back what is missing when an older copy of the trip is opened over it', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    const older = page.trip!;
    page.put('baths');
    await pass(3000);
    page.trip = older;
    page.put('opera');
    await pass(3000);
    expect(Object.keys(db.load(ID)!.trip.items).sort()).toEqual(['baths', 'opera']);
    expect(Object.keys(page.trip!.items).sort()).toEqual(['baths', 'opera']);
  });

  it('leaves a half-typed web address alone and does not send it over and over', async () => {
    const page = openPage(db, newTrip());
    await pass(1000);
    page.put('hotel', { url: 'www.boo' });
    await pass(5 * MINUTE);
    expect(page.trip!.items.hotel.url).toBe('www.boo');
    expect(db.load(ID)!.trip.items.hotel.url).toBeNull();
    expect(page.did('save')).toBe(2);
    expect(page.sync.status()).toBe('saved');
  });

  it('does not overwrite the other person when merged changes could not be stored here', async () => {
    const statuses: SyncStatus[] = [];
    const remote: RemoteStore = { load: async (id) => db.load(id), save: async (trip, base) => db.save(JSON.stringify(trip), base) };
    db.save(JSON.stringify({ ...newTrip(), checks: { passports: { on: true, updatedAt: 5 } } }), null);
    let trip = newTrip();
    let full = true;
    const write = (next: Trip) => {
      if (full) throw new Error('QuotaExceededError');
      trip = next;
    };
    const sync = createSync({ remote, read: () => trip, write, onStatus: (s) => statuses.push(s) });
    sync.start();
    await pass(10_000);
    expect(statuses).toEqual(['saving', 'offline']);
    expect(db.load(ID)?.version).toBe(1);
    full = false;
    await pass(MINUTE);
    expect(trip.checks.passports.on).toBe(true);
    expect(sync.status()).toBe('saved');
    sync.stop();
  });

  it('gives a broken server room instead of hammering it', async () => {
    let n = 0;
    const save = vi.fn(async () => ({ status: 'conflict' as const, version: ++n, trip: { ...newTrip(), checks: { x: { on: true, updatedAt: n } } } }));
    let trip: Trip = { ...newTrip(), checks: { mine: { on: true, updatedAt: 1 } } };
    const sync = createSync({ remote: { load: async () => null, save }, read: () => trip, write: (t) => void (trip = t) });
    sync.start();
    await pass(MINUTE);
    expect(sync.status()).toBe('offline');
    expect(save.mock.calls.length).toBeLessThan(40);
    sync.stop();
  });

  it('does not call a trip saved when it breaks a limit', async () => {
    const page = openPage(db, { ...newTrip(), route: { ...newTrip().route, legs: [{ city: 'vienna', nights: 50 }] } });
    await pass(MINUTE);
    expect(page.sync.status()).toBe('offline');
    expect(db.load(ID)).toBeNull();
    page.change((trip, updatedAt) => ({ ...trip, route: { ...newTrip().route, updatedAt } }));
    await pass(2000);
    expect(page.sync.status()).toBe('saved');
  });
});

describe('two devices', () => {
  const same = (...pages: { trip: Trip | null }[]) => {
    for (const page of pages) expect(page.trip).toEqual(db.load(ID)?.trip);
  };

  it('both make the first save at the same moment', async () => {
    const laptop = openPage(db, newTrip());
    const phone = openPage(db, newTrip());
    laptop.put('baths');
    phone.put('opera');
    await pass(20_000);
    expect(Object.keys(db.load(ID)!.trip.items).sort()).toEqual(['baths', 'opera']);
    same(laptop, phone);
  });

  it('both edit offline, then come back one after the other', async () => {
    const laptop = openPage(db, newTrip());
    laptop.put('baths');
    laptop.put('opera');
    await pass(2000);
    const phone = openPage(db, db.load(ID)!.trip);
    await pass(1000);

    laptop.line.up = phone.line.up = false;
    laptop.put('baths', { note: 'from the laptop' });
    laptop.put('museum');
    await pass(5000);
    phone.put('baths', { note: 'from the phone, later' });
    phone.put('opera', { deleted: true });
    phone.put('cafe');
    await pass(5 * MINUTE);
    expect([laptop.sync.status(), phone.sync.status()]).toEqual(['offline', 'offline']);

    phone.line.up = true;
    phone.online();
    await pass(30_000);
    laptop.line.up = true;
    laptop.online();
    await pass(30_000);

    same(laptop, phone);
    const { items } = laptop.trip!;
    expect(Object.keys(items).sort()).toEqual(['baths', 'cafe', 'museum', 'opera']);
    expect(items.baths.note).toBe('from the phone, later');
    expect(items.opera.deleted).toBe(true);
  });

  it('an edit wins over the copy it was made on, even from a phone whose clock is ten minutes slow', async () => {
    const laptop = openPage(db, newTrip());
    laptop.put('baths', { note: 'from the laptop' });
    await pass(2000);
    const phone = openPage(db, db.load(ID)!.trip, { clock: -10 * MINUTE });
    await pass(1000);
    phone.put('baths', { note: 'from the phone, later' });
    await pass(20_000);
    expect(laptop.trip!.items.baths.note).toBe('from the phone, later');
    same(laptop, phone);
  });

  it('end up identical with nothing lost, whatever happens on the way', { timeout: 60_000 }, async () => {
    for (let run = 1; run <= 25; run++) {
      let seed = run * 7919;
      const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
      const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];

      db = new Database();
      const clocks = [0, pick([0, -3 * MINUTE, 2 * MINUTE])];
      const pages = clocks.map((clock) => openPage(db, newTrip(), { clock }));
      /** Every edit either of them ever made, merged the moment it was made. */
      let everything = newTrip();

      for (let step = 0; step < 40; step++) {
        const who = pick([0, 1]);
        const page = pages[who];
        const what = random();
        if (what < 0.5) {
          const id = pick(['a', 'b', 'c', 'd', 'e']);
          if (random() < 0.7) page.put(id, { note: `${who}${step}`, deleted: random() < 0.25, slot: pick(['morning', 'evening']) });
          else if (random() < 0.5) page.change((trip, updatedAt) => ({ ...trip, checks: { ...trip.checks, [id]: { on: random() < 0.5, updatedAt } } }));
          else page.change((trip, updatedAt) => ({ ...trip, route: { ...trip.route, start: pick(['2027-03-07', '2027-07-01']), updatedAt } }));
          everything = mergeTrips(everything, page.trip!);
        } else if (what < 0.6) page.line.up = !page.line.up;
        else if (what < 0.65) page.line.loseAnswers = !page.line.loseAnswers;
        else if (what < 0.7) page.line.ms = pick([10, 300, 4000]);
        else if (what < 0.75) page.hide();
        else if (what < 0.85) page.show();
        else if (what < 0.9) {
          page.close();
          pages[who] = openPage(db, parseTrip(JSON.parse(JSON.stringify(page.trip))), { clock: clocks[who] });
          pages[who].line.up = page.line.up;
        }
        if (random() < 0.7) await pass(pick([5, 90, 700, 1250, 5000, 16_000, 70_000]));
      }

      for (const page of pages) {
        Object.assign(page.line, { up: true, ms: 100, loseAnswers: false });
        page.show();
        page.online();
      }
      await pass(90_000);
      expect(db.load(ID)?.trip, `run ${run}`).toEqual(everything);
      same(...pages);
      expect(pages.map((page) => page.sync.status())).toEqual(['saved', 'saved']);

      const quiet = pages.map((page) => [page.did('save'), page.written]);
      await pass(MINUTE);
      expect(pages.map((page) => [page.did('save'), page.written])).toEqual(quiet);
      for (const page of pages) page.close();
      vi.clearAllTimers();
    }
  });
});
