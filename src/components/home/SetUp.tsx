'use client';

import { Minus, Plus, TrainFront } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { HOME_CITY } from '@/config';
import { CITIES } from '@/lib/data';
import { addDays, formatDate, today } from '@/lib/dates';
import type { SeasonId } from '@/lib/flights';
import { beginTrip, moveTrip } from '@/lib/store';
import { homeDate, nightsTotal, splitNights } from '@/lib/trip';
import type { CityId, Leg, Trip } from '@/lib/types';
import { Calendar } from './Calendar';
import { SEASONS } from './season';
import styles from './setup.module.css';

const LENGTHS = [
  { nights: 8, label: '10 days' },
  { nights: 13, label: 'Two weeks' },
  { nights: 20, label: 'Three weeks' },
];

/** All six orders. The first two follow the train line without doubling back. */
const ORDERS: CityId[][] = [
  ['budapest', 'vienna', 'prague'],
  ['prague', 'vienna', 'budapest'],
  ['vienna', 'budapest', 'prague'],
  ['vienna', 'prague', 'budapest'],
  ['budapest', 'prague', 'vienna'],
  ['prague', 'budapest', 'vienna'],
];
const names = (order: CityId[]) => order.map((c) => CITIES[c].name).join(', ');

/** On the first page this is one section among others. On its own page it is the page, so its headings go up a level. */
export function SetUp({ season = 'march', trip, alone }: { season?: SeasonId; trip?: Trip; alone?: boolean }) {
  const Title = alone ? 'h1' : 'h2';
  const Sub = alone ? 'h2' : 'h3';
  const router = useRouter();
  const [start, setStart] = useState(trip?.route.start ?? SEASONS[season].start);
  const [legs, setLegs] = useState<Leg[]>(trip?.route.legs ?? splitNights(ORDERS[0], 13));
  const nights = nightsTotal(legs);
  const end = homeDate({ start, legs });
  const booked = trip?.checks['book-flights']?.on && (start !== trip.route.start || end !== homeDate(trip.route));
  const order = legs.map((l) => l.city);

  const step = (i: number, by: number) => setLegs(legs.map((l, n) => (n === i ? { ...l, nights: Math.min(21, Math.max(1, l.nights + by)) } : l)));
  const reorder = (key: string) => {
    const kept = new Map(legs.map((l) => [l.city, l.nights]));
    setLegs(ORDERS[Number(key)].map((city) => ({ city, nights: kept.get(city)! })));
  };

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    if (trip) moveTrip({ start, legs });
    else beginTrip({ start, legs });
    router.push('/plan');
  };

  return (
    <section className={`page ${styles.section}`} aria-labelledby="dates" id="set-up">
      <Title id="dates">{trip ? 'Change your dates' : 'Pick your dates'}</Title>
      <p className={styles.lead}>{trip ? 'What you’ve already planned moves along with you.' : 'Nothing is booked and nothing is final. You can change any of this later.'}</p>
      <form className={styles.form} onSubmit={go}>
        <div>
          <Sub>The day you leave {HOME_CITY}</Sub>
          <Calendar start={start} end={end} min={addDays(today(), 1)} onPick={setStart} />
          {start.startsWith('2027-03') && <p className={styles.tip}>Leaving Tuesday the 9th was about $600 cheaper for two than Sunday the 7th when we checked.</p>}
        </div>

        <div>
          <Sub>How long you’re away</Sub>
          <div className={styles.lengths} role="group" aria-label="How long">
            {LENGTHS.map((l) => (
              <button type="button" key={l.nights} aria-pressed={nights === l.nights} onClick={() => setLegs(splitNights(order, l.nights))}>{l.label}</button>
            ))}
          </div>

          <Sub className={styles.next}>Nights in each city</Sub>
          <ol className={styles.legs}>
            {legs.map((l, i) => (
              <li key={l.city} data-city={l.city}>
                {i > 0 && <TrainFront className={styles.train} size={20} aria-label="by train to" />}
                <span className={styles.city}>{CITIES[l.city].name}</span>
                <span className={styles.stepper}>
                  <button type="button" onClick={() => step(i, -1)} disabled={l.nights <= 1} aria-label={`One night less in ${CITIES[l.city].name}`}><Minus size={20} aria-hidden="true" /></button>
                  <output aria-live="polite">{l.nights} {l.nights === 1 ? 'night' : 'nights'}</output>
                  <button type="button" onClick={() => step(i, 1)} disabled={l.nights >= 21} aria-label={`One night more in ${CITIES[l.city].name}`}><Plus size={20} aria-hidden="true" /></button>
                </span>
              </li>
            ))}
          </ol>

          <label className={styles.order}>
            The order you visit them
            <select className="field" value={ORDERS.findIndex((o) => o.join() === order.join())} onChange={(e) => reorder(e.target.value)}>
              {ORDERS.map((o, i) => <option key={o.join()} value={i}>{names(o)}</option>)}
            </select>
          </label>
          {order[1] !== 'vienna' && <p className={styles.tip}>Vienna sits between the other two on the train line, so putting it in the middle saves you a few hours of travel.</p>}
        </div>

        <div className={styles.finish}>
          {booked && <p className={styles.booked}>Your flights are booked for {formatDate(trip.route.start)} and {formatDate(homeDate(trip.route))}. They won’t change by themselves, so talk to the airline before you change these dates.</p>}
          <p>
            Leave <strong className="whole">{formatDate(start)}</strong>, land in {CITIES[order[0]].name} the next day, and be home <strong className="whole">{formatDate(end, 'full')}</strong>.
          </p>
          <button className="btn">{trip ? 'Save these dates' : 'Unroll our trip'}</button>
        </div>
      </form>
    </section>
  );
}
