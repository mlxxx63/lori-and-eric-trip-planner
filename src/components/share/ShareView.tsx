'use client';

import { CalendarPlus, Check, Copy, Mail, Printer, Send } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { encode } from 'uqr';
import { NoTrip } from '@/components/NoTrip';
import { PageTop } from '@/components/PageTop';
import { saveCalendar } from '@/lib/ics';
import { notify, useStore } from '@/lib/store';
import { packTrip, QR_LIMIT } from '@/lib/sync/link';
import type { Trip } from '@/lib/types';
import styles from './share.module.css';

export function ShareView() {
  const ready = useStore('ready');
  const trip = useStore('trip');
  if (ready && !trip) return <NoTrip title="Nothing to share yet" text="Once you’ve picked your dates, you can open the same trip on another phone or print it." />;
  return (
    <>
      <PageTop title="Take it with you" focus={trip?.route.legs[0].city ?? 'budapest'}>
        <p>Open the trip on another phone, put it in your calendar, or print it for your bag.</p>
      </PageTop>
      {trip && <Share trip={trip} />}
    </>
  );
}

function useLink(trip: Trip, stored: boolean) {
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const put = (hash: string) => live && setLink(`${location.origin}/trip#${hash}`);
    if (stored) put(trip.id);
    else void packTrip(trip).then((packed) => put(`p=${packed}`));
    return () => {
      live = false;
    };
  }, [trip, stored]);
  return link;
}

function Share({ trip }: { trip: Trip }) {
  const sync = useStore('sync');
  const shared = sync !== 'device-only';
  // Without a database, or when it can't be reached, the link carries a copy of the whole trip instead
  const link = useLink(trip, shared && sync !== 'offline');
  const [copied, setCopied] = useState(false);
  const [canSend, setCanSend] = useState(false);
  useEffect(() => setCanSend('share' in navigator), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link!);
      setCopied(true);
      setTimeout(() => setCopied(false), 4000);
    } catch {
      notify('That didn’t copy. Press and hold the link below to copy it yourself.');
    }
  };
  const send = () => void navigator.share({ title: 'Our trip', text: 'Here’s our trip to Budapest, Vienna and Prague:', url: link! }).catch(() => {});

  return (
    <div className={`page ${styles.columns}`}>
      <section aria-labelledby="phone">
        <h2 id="phone">On another phone</h2>
        {link && <Code link={link} />}
        <div className={styles.buttons}>
          {canSend && <button className="btn" onClick={send} disabled={!link}><Send size={20} aria-hidden="true" /> Send the link</button>}
          <a className={`btn ${canSend ? 'quiet' : ''}`} href={link ? `mailto:?subject=${encodeURIComponent('Our trip')}&body=${encodeURIComponent(`Here’s our trip to Budapest, Vienna and Prague:\n\n${link}\n`)}` : undefined}><Mail size={20} aria-hidden="true" /> Email it</a>
          <button className="btn quiet" onClick={copy} disabled={!link}>{copied ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />} {copied ? 'Copied' : 'Copy the link'}</button>
        </div>
        <p className={styles.note}>
          {shared
            ? 'Both phones show the same trip. When one of you changes something, it turns up on the other within a few seconds.'
            : 'This sends a copy of the trip as it is now. Changes you make later stay on this device, so send it again if you change a lot.'}
        </p>
        <p className={styles.note}>Anyone with the link can {shared ? 'open and change your trip' : 'read your plans'}, so only send it to people you trust.</p>
        {shared && <Status />}
      </section>

      <section aria-labelledby="calendar">
        <h2 id="calendar">In your calendar</h2>
        <p>Saves a file with every travel day and plan. Open it, and your phone or computer offers to add it all.</p>
        <div className={styles.buttons}>
          <button className="btn quiet" onClick={() => saveCalendar(trip)}><CalendarPlus size={21} aria-hidden="true" /> Get the calendar file</button>
        </div>
        <h2 className={styles.second}>On paper</h2>
        <p>Every day, address and note on a few pages, for when the battery runs out.</p>
        <div className={styles.buttons}>
          <Link className="btn quiet" href="/print"><Printer size={21} aria-hidden="true" /> See it ready to print</Link>
        </div>
      </section>
    </div>
  );
}

function Status() {
  const sync = useStore('sync');
  return (
    <p className={styles.status} data-sync={sync} role="status">
      {{ 'device-only': '', saving: 'Saving your latest changes…', saved: 'Everything is saved.', offline: 'You’re offline. Your changes are safe on this device and will be sent when you’re back online.' }[sync]}
    </p>
  );
}

function Code({ link }: { link: string }) {
  if (link.length > QR_LIMIT) return <p className={styles.note}>There’s a lot in your plan, too much for a code to scan. Send yourself the link instead.</p>;
  const { data, size } = encode(link, { ecc: link.length > 400 ? 'L' : 'M', border: 3 });
  const squares = data.flatMap((row, y) => row.flatMap((on, x) => (on ? `M${x} ${y}h1v1h-1z` : []))).join('');
  return (
    <figure className={styles.code} data-dense={size > 60 || undefined}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="A code that opens this trip when you scan it with a phone camera" shapeRendering="crispEdges">
        <path d={squares} />
      </svg>
      <figcaption>Point the other phone’s camera at this, then tap the link that pops up.</figcaption>
    </figure>
  );
}
