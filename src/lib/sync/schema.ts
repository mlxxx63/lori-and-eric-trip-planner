import { z } from 'zod';
import { CITY_IDS, SLOTS, type Trip } from '../types';
import { isTripId } from './share-code';

/** The most a saved trip can hold. Longer text is cut when it is saved, so forms should stop at the same length. */
export const LIMITS = {
  nights: 21,
  items: 400,
  checks: 200,
  title: 200,
  note: 2000,
  url: 2000,
  /** The whole trip as JSON. The database refuses more than this too. */
  bytes: 256 * 1024,
} as const;

/** Cut to length, without NUL or half an emoji: Postgres stores neither, so one would block every later save. */
const text = (max: number) =>
  z.string().transform((s) => s.slice(0, max).replace(/[\0\uD800-\uDFFF]/gu, ''));

/** Assigning to a __proto__ key would replace the object's prototype instead of adding a record. */
const key = z
  .string()
  .regex(/^[^\0\uD800-\uDFFF]{1,100}$/u)
  .refine((s) => s !== '__proto__');

/** 20xx only, because the day after 9999-12-31 no longer looks like YYYY-MM-DD. */
const day = z.iso.date().startsWith('20');

/** A later edit has to be able to beat any stamp, so it stops at the last Date, well inside the safe integers. */
const updatedAt = z.int().min(0).max(8.64e15);

/** Web links only, never javascript: or data:. The length is checked after escaping, which can make it longer. */
function webUrl(s: string): string | null {
  try {
    const { protocol, href } = new URL(s);
    return /^https?:$/.test(protocol) && href.length <= LIMITS.url ? href : null;
  } catch {
    return null;
  }
}
const url = z.string().transform(webUrl).nullable().catch(null);

const route = z.object({
  start: day,
  legs: z
    .array(z.object({ city: z.enum(CITY_IDS), nights: z.int().min(1).max(LIMITS.nights) }))
    .min(1)
    .refine((legs) => new Set(legs.map((leg) => leg.city)).size === legs.length),
  updatedAt,
});

const item = z.object({
  id: key,
  date: z.union([z.literal(''), day]),
  slot: z.enum(SLOTS),
  title: text(LIMITS.title),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().catch(null),
  note: text(LIMITS.note).catch(''),
  refId: key.nullable().catch(null),
  costCad: z.number().min(0).max(1_000_000).nullable().catch(null),
  url,
  order: z.number().catch(0),
  updatedAt,
  deleted: z.boolean(),
});

const stay = z.object({
  name: text(LIMITS.title),
  url,
  note: text(LIMITS.note).catch(''),
  refId: key.nullable().catch(null),
  updatedAt,
  deleted: z.boolean(),
});

const check = z.object({ on: z.boolean(), updatedAt });

const outline = z.object({
  v: z.literal(1),
  id: z.string().refine(isTripId),
  route,
  items: z.unknown().optional(),
  stays: z.unknown().optional(),
  checks: z.unknown().optional(),
});

/** Keeps the good entries and drops the rest, so one bad record never costs them the trip. */
function records<T>(value: unknown, keys: z.ZodType<string>, values: z.ZodType<T>): [string, T][] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([id, raw]): [string, T][] => {
    const parsed = values.safeParse(raw);
    return parsed.success && keys.safeParse(id).success ? [[id, parsed.data]] : [];
  });
}

/** Past the limit, removal markers go first and then the oldest edits, the same ones on every device. */
function atMost<T extends { updatedAt: number; deleted?: boolean }>(max: number, list: [string, T][]): [string, T][] {
  if (list.length <= max) return list;
  const removed = (record: T) => Number(record.deleted ?? false);
  return list
    .sort(([x, a], [y, b]) => removed(a) - removed(b) || b.updatedAt - a.updatedAt || (x < y ? -1 : 1))
    .slice(0, max);
}

/**
 * The only door for trips from storage, a link or the database. Anyone with the code can write there,
 * so nothing is trusted. null means it is not a trip at all. Parsing a parsed trip changes nothing.
 */
export function parseTrip(value: unknown): Trip | null {
  const parsed = outline.safeParse(value);
  if (!parsed.success) return null;
  const { v, id, route, items, stays, checks } = parsed.data;
  return {
    v,
    id,
    route,
    items: Object.fromEntries(atMost(LIMITS.items, records(items, key, item).filter(([k, it]) => it.id === k))),
    stays: Object.fromEntries(records(stays, z.enum(CITY_IDS), stay)),
    checks: Object.fromEntries(atMost(LIMITS.checks, records(checks, key, check))),
  };
}
