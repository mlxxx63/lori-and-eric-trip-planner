import type { Trip } from '../types';

type Stamped = { updatedAt: number };

/** The updatedAt for an edit: later than anything in the trip, so it wins even if this phone's clock is slow. */
export function stampAfter(trip: Trip | null): number {
  if (!trip) return Date.now();
  const records: Stamped[] = [trip.route, ...[trip.items, trip.stays, trip.checks].flatMap((r) => Object.values(r))];
  return Math.max(Date.now(), ...records.map((record) => record.updatedAt + 1));
}

/** Equal content, in whatever order the keys are: Postgres returns them in its own. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const [x, y] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((key) => Object.hasOwn(y, key) && same(x[key], y[key]));
}

/** The same text for the same content. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
}

/** The later write wins. In the same millisecond the text decides, so both devices pick the same one. */
function newer<T extends Stamped>(a: T, b: T): T {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  return same(a, b) || canonical(a) > canonical(b) ? a : b;
}

function mergeRecords<T extends Stamped>(a: Record<string, T>, b: Record<string, T>): Record<string, T> {
  const merged = { ...a };
  for (const [id, theirs] of Object.entries(b)) {
    merged[id] = Object.hasOwn(a, id) ? newer(a[id], theirs) : theirs;
  }
  return merged;
}

/** Joins two copies of the same trip, record by record. The order and number of merges never matter. */
export function mergeTrips(a: Trip, b: Trip): Trip {
  return {
    v: 1,
    id: a.id,
    route: newer(a.route, b.route),
    items: mergeRecords(a.items, b.items),
    stays: mergeRecords(a.stays, b.stays),
    checks: mergeRecords(a.checks, b.checks),
  };
}
