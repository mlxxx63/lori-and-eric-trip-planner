import type { Trip } from '../types';
import { parseTrip } from './schema';

export interface RemoteStore {
  load(id: string): Promise<{ trip: Trip; version: number } | null>;
  /** baseVersion is the version last seen, or null when this device has never seen the trip there. */
  save(
    trip: Trip,
    baseVersion: number | null,
  ): Promise<{ status: 'saved'; version: number } | { status: 'conflict'; trip: Trip; version: number }>;
}

type Stored = { data: object; version: number };
type SaveAnswer = { status: 'saved'; version: number } | ({ status: 'conflict' } & Stored) | null;

/** null until both public Supabase settings are filled in. The app then keeps trips on the device. */
export function createRemote(): RemoteStore | null {
  // Written out in full because Next replaces these exact expressions when it builds.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: key };
  // An sb_publishable_ key goes on apikey only: it is not a JWT, and Supabase rejects it as a bearer
  // token. The older anon key is a JWT and is sent as both.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

  async function call(name: string, args: object): Promise<unknown> {
    const body = new TextEncoder().encode(JSON.stringify(args));
    const res = await fetch(new URL(`/rest/v1/rpc/${name}`, url), {
      method: 'POST',
      headers,
      body,
      // Lets a save outlive the page when a phone closes it. Browsers refuse this above 64 KB.
      keepalive: body.length < 60_000,
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`${name} answered ${res.status}`);
    return res.json();
  }

  function open(id: string, { data, version }: Stored): { trip: Trip; version: number } {
    // The id inside the data is whatever someone wrote there. The one that was asked for counts.
    const trip = parseTrip({ ...data, id });
    if (!trip) throw new Error('The stored trip cannot be read');
    return { trip, version };
  }

  return {
    async load(id) {
      const stored = (await call('trip_planner_load', { p_id: id })) as Stored | null;
      return stored && open(id, stored);
    },
    async save(trip, baseVersion) {
      const save = async (base: number | null) =>
        (await call('trip_planner_save', { p_id: trip.id, p_data: trip, p_base: base })) as SaveAnswer;
      // null means the row was removed from the database. This device still has the trip, so store it again.
      const answer = (await save(baseVersion)) ?? (await save(null));
      if (!answer) throw new Error('The trip could not be saved');
      return answer.status === 'saved' ? answer : { status: 'conflict', ...open(trip.id, answer) };
    },
  };
}
