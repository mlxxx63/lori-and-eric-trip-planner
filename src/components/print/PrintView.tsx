'use client';

import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { PHOTOS } from '@/components/Letter';
import { NoTrip } from '@/components/NoTrip';
import { GIFT } from '@/config';
import { stayDates } from '@/lib/budget';
import { CITIES, isEvent } from '@/lib/data';
import { formatDate, formatRange, formatTime } from '@/lib/dates';
import { formatCad } from '@/lib/money';
import { practical } from '@/lib/practical';
import { refOf, useStore } from '@/lib/store';
import { trainBetween } from '@/lib/travel';
import { buildDays, homeDate, itemsOn, type Day } from '@/lib/trip';
import { SLOTS, type Trip } from '@/lib/types';
import styles from './print.module.css';

const NAMES = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

function travel(d: Day) {
  const city = CITIES[d.city].name;
  if (d.kind === 'fly-out') return `Fly from Halifax to ${city}, landing the next day`;
  if (d.kind === 'fly-home') return `Fly home from ${city}`;
  if (d.kind === 'arrive') return `Land in ${city}`;
  const train = d.kind === 'move' && d.from ? trainBetween(d.from, d.city) : null;
  return train ? `Train to ${city}: ${train.fromStation} to ${train.toStation}, ${train.time.toLowerCase()}` : null;
}

export function PrintView() {
  const ready = useStore('ready');
  const trip = useStore('trip');
  if (!ready) return null;
  if (!trip) return <NoTrip title="Nothing to print yet" text="Pick your dates and fill in a day or two, then come back for the paper copy." />;
  return <Paper trip={trip} />;
}

function Paper({ trip }: { trip: Trip }) {
  const stays = stayDates(trip);
  return (
    <main className={styles.paper}>
      <div className={styles.buttons}>
        <Link className="btn quiet" href="/"><ArrowLeft size={20} aria-hidden="true" /> Back to the trip</Link>
        <button className="btn" onClick={() => window.print()}><Printer size={20} aria-hidden="true" /> Print</button>
      </div>

      <header className={styles.cover}>
        <div>
          <h1>{GIFT.names}</h1>
          <p className={styles.dates}>{trip.route.legs.map((l) => CITIES[l.city].name).join(', ')}. {formatRange(trip.route.start, homeDate(trip.route))} {trip.route.start.slice(0, 4)}</p>
        </div>
        {PHOTOS && <img src="/photos/together.webp" width={880} height={1100} alt="Lori and Eric" />}
      </header>

      <section>
        <h2>Where you’re staying</h2>
        <ul className={styles.stays}>
          {trip.route.legs.map(({ city }) => {
            const stay = trip.stays[city]?.deleted ? null : trip.stays[city];
            return (
              <li key={city}>
                <strong>{CITIES[city].name}, {formatRange(stays[city].from, stays[city].to)}</strong>
                <span>{stay ? [stay.name, stay.note].filter(Boolean).join('. ') : <i className={styles.line}><span className="sr-only">Not chosen yet</span></i>}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {buildDays(trip.route).map((d) => {
        const items = itemsOn(trip, d.date);
        const move = travel(d);
        return (
          <section key={d.date} className={styles.day}>
            <h2>{formatDate(d.date)} <span>{CITIES[d.city].name}</span></h2>
            {move && <p>{move}</p>}
            {SLOTS.map((slot) => {
              const list = itemsOn(trip, d.date, slot);
              return list.length > 0 && (
                <div key={slot} className={styles.slot}>
                  <h3>{NAMES[slot]}</h3>
                  <ul>
                    {list.map((i) => {
                      const ref = refOf(i);
                      return (
                        <li key={i.id}>
                          <strong>{i.time ? `${formatTime(i.time)}, ` : ''}{i.title}</strong>
                          {ref && <span>{isEvent(ref) && ref.venue !== i.title ? `${ref.venue}, ` : ''}{ref.address}</span>}
                          {i.note && <span>{i.note}</span>}
                          {!!i.costCad && <span>About {formatCad(i.costCad)} for two</span>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {!items.length && !move && <p className={styles.free}>Nothing planned. Wander.</p>}
          </section>
        );
      })}

      <section className={styles.day}>
        <h2>If you need help</h2>
        <p>Call <strong>112</strong> for any emergency in Hungary, Austria or Czechia.</p>
        <ul className={styles.words}>
          {practical.phrases.filter((p) => trip.route.legs.some((l) => l.city === p.city)).map((p) => (
            <li key={p.city}>
              <strong>{p.language}</strong>
              {['Hello', 'Thank you', 'Do you speak English?', 'The bill, please'].map((e) => p.items.find((i) => i.english === e)!).map((i) => <span key={i.english}>{i.english}: <b lang={p.speech}>{i.local}</b> ({i.say})</span>)}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
