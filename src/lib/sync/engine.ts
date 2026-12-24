import type { Trip } from '../types';
import { mergeTrips, same } from './merge';
import type { RemoteStore } from './remote';
import { parseTrip } from './schema';

export type SyncStatus = 'device-only' | 'saving' | 'saved' | 'offline';

const SAVE_AFTER = 1_200;
const LOOK_EVERY = 15_000;
const RETRY_FROM = 2_000;
const RETRY_AT_MOST = 60_000;
/** Every real conflict means the other person's save got in first. Many in a row means something is broken. */
const CONFLICTS_AT_MOST = 5;

interface SyncOptions {
  /** null when there is no database: the trip then stays on this device. */
  remote: RemoteStore | null;
  /** The trip on this device, including an edit made this very moment. null until there is one. */
  read: () => Trip | null;
  /** Called with the merged trip when the other person changed something. read() must return it right away. */
  write: (trip: Trip) => void;
  /** Called on start and whenever the status changes. */
  onStatus?: (status: SyncStatus) => void;
  timers?: Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'>;
  doc?: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

export function createSync({
  remote,
  read,
  write,
  onStatus,
  timers = globalThis,
  doc = globalThis.document,
  win = globalThis.window,
}: SyncOptions) {
  let status: SyncStatus = remote ? 'saving' : 'device-only';
  let running = false;
  let busy = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The last copy known to be on the server. */
  let stored: { trip: Trip; version: number } | null = null;
  const known = (id: string) => (stored?.trip.id === id ? stored : null);

  function report(next: SyncStatus) {
    if (!running || next === status) return;
    status = next;
    onStatus?.(next);
  }

  /**
   * What to send: the trip here plus everything the server is known to have. An older copy can turn up
   * here, from a link or a second tab, and it must not wipe newer things from the server.
   * null when there is no trip or it breaks a limit.
   */
  function outgoing(): Trip | null {
    const mine = read();
    const theirs = mine && known(mine.id)?.trip;
    return parseTrip(mine && theirs ? mergeTrips(mine, theirs) : mine);
  }

  function unsaved(): boolean {
    const mine = read();
    const theirs = mine && known(mine.id)?.trip;
    // Nearly always true, and far cheaper than working out what would be sent.
    if (!mine || same(mine, theirs)) return false;
    const trip = outgoing();
    return !trip || !same(trip, theirs);
  }

  function wait(ms: number) {
    timers.clearTimeout(timer);
    timer = timers.setTimeout(() => void sync(), ms);
  }

  function planNext() {
    if (!running) return;
    const edits = unsaved();
    if (!edits && doc?.visibilityState === 'hidden') return;
    if (failures > 0) wait(Math.min(RETRY_FROM * 2 ** (failures - 1), RETRY_AT_MOST));
    else wait(edits ? SAVE_AFTER : LOOK_EVERY);
  }

  async function sync() {
    if (!remote || !running || busy) return;
    busy = true;
    timers.clearTimeout(timer);
    try {
      await exchange(remote);
      failures = 0;
      report(unsaved() ? 'saving' : 'saved');
    } catch {
      failures += 1;
      report('offline');
    } finally {
      busy = false;
      planNext();
    }
  }

  async function exchange(remote: RemoteStore) {
    const id = read()?.id;
    if (!id) return;
    // While a request was out, sync may have been stopped or another trip opened. Its answer is then void.
    const outdated = () => !running || read()?.id !== id;

    // With edits to send there is no need to look first: a save on an old version returns the newer trip.
    if (!known(id) || !unsaved()) {
      const found = await remote.load(id);
      if (outdated()) return;
      if (found) receive(found);
      else stored = null;
    }

    for (let conflicts = 0; unsaved(); conflicts += 1) {
      const trip = outgoing();
      if (!trip || conflicts > CONFLICTS_AT_MOST) throw new Error('This trip cannot be saved');
      if (status !== 'offline') report('saving');
      const answer = await remote.save(trip, known(id)?.version ?? null);
      if (outdated()) return;
      if (answer.status === 'conflict') {
        receive(answer);
        continue;
      }
      // Only what was sent is safe. An edit made meanwhile still counts as unsaved and goes out next.
      receive({ trip, version: answer.version });
      return;
    }
  }

  /** Merges what the server has into the trip as it is now, not as it was when the request left. */
  function receive(found: { trip: Trip; version: number }) {
    const mine = read();
    if (!mine) return;
    const merged = mergeTrips(mine, found.trip);
    // Compared the way it is sent too, so a web address still being typed is not replaced by its cleaned copy.
    if (!same(merged, mine) && !same(parseTrip(merged), parseTrip(mine))) write(merged);
    stored = found;
  }

  /** The page may be gone before an answer arrives, so send and forget. The next visit sorts out the rest. */
  function flush() {
    const trip = outgoing();
    if (!remote || !trip || !unsaved()) return;
    remote.save(trip, known(trip.id)?.version ?? null).catch(() => {});
  }

  const onVisibility = () => {
    // A phone freezes a hidden page within seconds, so an edit cannot wait for its timer there.
    if (doc.visibilityState !== 'hidden' || unsaved()) void sync();
    else timers.clearTimeout(timer);
  };
  const onFocus = () => void sync();
  const onOnline = () => {
    failures = 0;
    void sync();
  };

  return {
    start() {
      if (running) return;
      running = true;
      onStatus?.(status);
      if (!remote) return;
      doc?.addEventListener('visibilitychange', onVisibility);
      win?.addEventListener('focus', onFocus);
      win?.addEventListener('online', onOnline);
      win?.addEventListener('pagehide', flush);
      void sync();
    },
    stop() {
      if (!running) return;
      flush();
      running = false;
      timers.clearTimeout(timer);
      doc?.removeEventListener('visibilitychange', onVisibility);
      win?.removeEventListener('focus', onFocus);
      win?.removeEventListener('online', onOnline);
      win?.removeEventListener('pagehide', flush);
    },
    /** Call after every local edit, once read() returns the edited trip. */
    changed() {
      if (!remote || !running) return;
      if (status !== 'offline') report('saving');
      wait(SAVE_AFTER);
    },
    status: () => status,
  };
}
