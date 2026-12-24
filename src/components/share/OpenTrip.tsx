'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageTop } from '@/components/PageTop';
import { CITIES } from '@/lib/data';
import { formatDate, formatRange } from '@/lib/dates';
import { openTrip, useStore } from '@/lib/store';
import { unpackTrip } from '@/lib/sync/link';
import { createRemote } from '@/lib/sync/remote';
import { isTripId } from '@/lib/sync/share-code';
import { homeDate } from '@/lib/trip';
import type { Trip } from '@/lib/types';
import styles from './share.module.css';

type State = { at: 'looking' } | { at: 'broken' } | { at: 'unreachable' } | { at: 'found'; trip: Trip };

/** The part after # never reaches a server, so nobody's log ends up with someone's trip code. */
async function read(hash: string): Promise<State> {
  const packed = hash.startsWith('p=') ? await unpackTrip(hash.slice(2)) : null;
  if (packed) return { at: 'found', trip: packed };
  if (!isTripId(hash)) return { at: 'broken' };
  const remote = createRemote();
  if (!remote) return { at: 'broken' };
  try {
    const found = await remote.load(hash);
    return found ? { at: 'found', trip: found.trip } : { at: 'broken' };
  } catch {
    return { at: 'unreachable' };
  }
}

const cities = (t: Trip) => t.route.legs.map((l) => CITIES[l.city].name).join(', ');

export function OpenTrip() {
  const router = useRouter();
  const ready = useStore('ready');
  const mine = useStore('trip');
  const [state, setState] = useState<State>({ at: 'looking' });
  const [tries, setTries] = useState(0);

  const open = (trip: Trip) => {
    openTrip(trip);
    router.replace('/');
  };

  useEffect(() => {
    if (!ready) return;
    let live = true;
    setState({ at: 'looking' });
    void read(location.hash.slice(1)).then((next) => {
      if (!live) return;
      // Nothing here to lose: this device is empty, or already has the same trip
      if (next.at === 'found' && (!mine || mine.id === next.trip.id)) open(next.trip);
      else setState(next);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, tries]);

  const again = () => setTries((n) => n + 1);
  if (state.at === 'looking') return <PageTop title="Opening your trip" focus="budapest"><p role="status">Just a moment.</p></PageTop>;
  if (state.at === 'found') {
    const { trip } = state;
    return (
      <>
        <PageTop title="You already have a trip here" focus={trip.route.legs[0].city}>
          <p>This link opens a different one: {cities(trip)}, {formatRange(trip.route.start, homeDate(trip.route))}.</p>
        </PageTop>
        <div className={`page ${styles.choose}`}>
          <p>The trip on this device leaves {formatDate(mine!.route.start, 'full')}. Opening the new one takes its place here.</p>
          <div className={styles.buttons}>
            <button className="btn" onClick={() => open(trip)}>Open the new trip</button>
            <Link className="btn quiet" href="/">Keep the one we have</Link>
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      <PageTop title={state.at === 'broken' ? 'That link didn’t work' : 'We couldn’t reach your trip'} focus="budapest">
        <p>{state.at === 'broken' ? 'Part of it may be missing. Ask for the link again, and tap it instead of typing it.' : 'Check that you’re online, then try again.'}</p>
      </PageTop>
      <div className={`page ${styles.choose}`}>
        <div className={styles.buttons}>
          {state.at === 'unreachable' && <button className="btn" onClick={again}>Try again</button>}
          <Link className={`btn ${state.at === 'unreachable' ? 'quiet' : ''}`} href="/">Go to the first page</Link>
        </div>
      </div>
    </>
  );
}
