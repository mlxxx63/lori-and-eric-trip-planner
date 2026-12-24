'use client';

import { ExternalLink, Plane } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { PageTop } from '@/components/PageTop';
import { bookedFlights, FLIGHT } from '@/lib/budget';
import { CITIES } from '@/lib/data';
import { formatDate, formatRange, isSummer, partOfDay } from '@/lib/dates';
import { borderStop, closestTo, duration, FLIGHTS_CHECKED, inSeason, itineraries, type Itinerary, type Journey, type SeasonId } from '@/lib/flights';
import { googleFlights } from '@/lib/links';
import { formatCad } from '@/lib/money';
import { addItems, removeItems, setCheck, useStore } from '@/lib/store';
import { homeDate } from '@/lib/trip';
import type { Trip } from '@/lib/types';
import styles from './flights.module.css';

const route = (i: Itinerary) =>
  i.into === i.homeFrom ? `Return to ${CITIES[i.into].name}` : `Into ${CITIES[i.into].name}, home from ${CITIES[i.homeFrom].name}`;
const link = (i: Itinerary) => googleFlights({ start: i.start, home: i.end, into: i.into, homeFrom: i.homeFrom });

export function FlightsView() {
  const ready = useStore('ready');
  const trip = useStore('trip');
  const season = trip && (isSummer(trip.route.start) ? 'july' : 'march');
  const other = season === 'july' ? 'march' : 'july';
  return (
    <>
      <PageTop title="Flights from Halifax" focus="halifax">
        <p>Nobody flies there without a stop. You’ll change planes at least once each way, and most trips take between 9 and 16 hours.</p>
      </PageTop>
      {ready && trip && <Yours trip={trip} />}

      <section className={`page ${styles.section}`} aria-labelledby="found">
        <h2 id="found">What we found</h2>
        <p className={styles.lead}>
          Complete tickets for two, there and back, economy, priced on Google Flights on {formatDate(FLIGHTS_CHECKED, 'day')}. Prices move every day, so open one to see it now.
        </p>
        {ready && season ? (
          <>
            <div className={styles.oneSeason}><Tickets season={season} /></div>
            <details className={styles.more}>
              <summary>See what {other === 'july' ? 'July' : 'March'} would cost</summary>
              <div className={styles.oneSeason}><Tickets season={other} /></div>
            </details>
          </>
        ) : (
          <div className={styles.seasons}>
            <Tickets season="march" />
            <Tickets season="july" />
          </div>
        )}
      </section>

      <section className={`page ${styles.section}`} aria-labelledby="tips">
        <h2 id="tips">Before you book</h2>
        <ul className={styles.tips}>
          <li><strong>Fly into one end, home from the other.</strong> It cost about the same as a return ticket, and it saves you a long train ride back to where you started.</li>
          <li><strong>Leave on a Tuesday.</strong> Tuesday 9 March was {formatCad(price('mar7-bud-prg') - price('mar9-bud-prg'))} less than Sunday 7 March for the same trip.</li>
          <li><strong>Leave about three hours at your first European airport.</strong> The border now takes everyone’s fingerprints and photo, and this December the line took an hour or more at many airports. If you change planes there, it comes before your next flight.</li>
          <li><strong>Or change planes in Toronto.</strong> Then the border check is at the very end of the trip there, with no flight left to miss. Our cheapest March ticket does exactly that.</li>
          <li><strong>Click right through before you trust a price.</strong> One ticket listed at $2,449 had become $3,126 by the last step.</li>
          <li><strong>Keep both flights on one ticket.</strong> If the first one is late, it’s the airline’s job to get you on the next.</li>
        </ul>
        <p>Next: <Link href="/good-to-know#airports">getting from the airport into town</Link>, and <Link href="/good-to-know#passports">what happens at the border</Link>.</p>
      </section>
    </>
  );
}

const price = (id: string) => itineraries.find((i) => i.id === id)!.totalCad;

function Yours({ trip }: { trip: Trip }) {
  const { start, legs } = trip.route;
  const into = legs[0].city;
  const homeFrom = legs[legs.length - 1].city;
  const home = homeDate(trip.route);
  const near = closestTo(start, into, homeFrom);
  const same = near && near.start === start && near.end === home && near.into === into && near.homeFrom === homeFrom;

  return (
    <section className={`page ${styles.section}`} aria-labelledby="yours">
      <h2 id="yours">For your dates</h2>
      <p className={styles.lead}>
        <strong>{formatDate(start)}</strong>, Halifax to {CITIES[into].name}. <strong>{formatDate(home)}</strong>, {CITIES[homeFrom].name} to Halifax.
      </p>
      <a className="btn" href={googleFlights({ start, home, into, homeFrom })} target="_blank" rel="noreferrer">
        See today’s prices on Google Flights <ExternalLink size={19} aria-hidden="true" />
      </a>
      <p className="small soft" style={{ marginTop: '0.6rem' }}>Opens with your dates and both of you already filled in, in Canadian dollars.</p>

      {near && (
        <div className={styles.ticket}>
          <div className={styles.ticketTop}>
            <h3>{same ? 'The ticket we found for these dates' : `The closest one we priced: ${formatRange(near.start, near.end)}, ${route(near).charAt(0).toLowerCase()}${route(near).slice(1)}`}</h3>
            <p><strong>{formatCad(near.totalCad)}</strong> for two</p>
          </div>
          <Way from="Halifax" to={CITIES[near.into].name} leg={near.out} />
          <Way from={CITIES[near.homeFrom].name} to="Halifax" leg={near.home} />
          {borderStop(near.out) && (
            <p className={styles.border}>
              Before you buy, look at the wait in {borderStop(near.out)}. The passport line is there, between flights, so you want about three hours.
              {near.tight && <strong className={styles.tight}> {near.tight}.</strong>}
            </p>
          )}
        </div>
      )}
      <Booked trip={trip} into={CITIES[into].name} home={home} />
    </section>
  );
}

/** One direction, drawn as the same dotted thread as the days. */
function Way({ from, to, leg }: { from: string; to: string; leg: Journey }) {
  return (
    <div className={styles.journey}>
      <ol>
        <li><strong>{leg.leaves}</strong><span>{from}</span></li>
        {leg.via.map((v) => <li key={v} className={styles.via}><span>Change in</span><span>{v}</span></li>)}
        <li><strong>{leg.arrives}{leg.nextDay ? ', next day' : ''}</strong><span>{to}</span></li>
      </ol>
      <p><Plane size={17} aria-hidden="true" /> {leg.airlines}, {duration(leg.minutes)} in all</p>
    </div>
  );
}

function Tickets({ season }: { season: SeasonId }) {
  return (
    <div>
      <h3>{season === 'march' ? 'Around early March' : 'Around early July'}</h3>
      <ul className={styles.list}>
        {inSeason(season).map((i) => (
          <li key={i.id}>
            <a href={link(i)} target="_blank" rel="noreferrer">
              <span className={styles.what}>
                <strong>{route(i)}</strong>
                <span>{formatRange(i.start, i.end)}</span>
                <span>There: {duration(i.out.minutes)}, by way of {and(i.out.via)}</span>
                <span>Home: {duration(i.home.minutes)}, by way of {and(i.home.via)}</span>
                {!borderStop(i.out) && <span className={styles.calm}>No passport line between flights on the way there</span>}
                {i.tight && <span className={styles.tight}>{i.tight}</span>}
              </span>
              <span className={styles.price}>{formatCad(i.totalCad)}</span>
              <ExternalLink size={18} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
const and = (via: string[]) => via.join(' and ');

/** Once they have bought tickets, the details belong on the first and last day of the plan. */
function Booked({ trip, into, home }: { trip: Trip; into: string; home: string }) {
  const id = useId();
  const [f, setF] = useState({ out: '', outTime: '', back: '', backTime: '', cost: '' });
  const field = (k: keyof typeof f) => ({ id: `${id}${k}`, className: 'field', value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });

  const old = bookedFlights(trip).map((i) => i.id);
  if (trip.checks['book-flights']?.on) {
    return (
      <p className={styles.done}>
        Your flights are booked. The details are on <Link href={`/plan?day=${trip.route.start}`}>your first</Link> and <Link href={`/plan?day=${home}`}>last day</Link>.{' '}
        <button onClick={() => { setCheck('book-flights', false); removeItems(old, 'Your flights are off the plan.'); }}>Not booked after all</button>
      </p>
    );
  }
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = Number(f.cost.replace(/\D/g, '')) || null;
    removeItems(old, '');
    addItems(
      [
        { date: trip.route.start, slot: partOfDay(f.outTime || '15:00'), title: `Flight to ${into}${f.out ? `, ${f.out.trim()}` : ''}`, time: f.outTime || null, refId: FLIGHT, costCad: cost, note: cost ? 'The price is for the whole trip, both ways.' : '' },
        { date: home, slot: partOfDay(f.backTime || '10:00'), title: `Flight home${f.back ? `, ${f.back.trim()}` : ''}`, time: f.backTime || null, refId: FLIGHT },
      ],
      'Your flights are on your first and last day.',
    );
    setCheck('book-flights', true);
  };
  return (
    <details className={styles.booked}>
      <summary>We’ve booked. Put it on our plan</summary>
      <form onSubmit={save}>
        <label htmlFor={`${id}out`}>Flight out<input {...field('out')} placeholder="For example AC 608" maxLength={80} /></label>
        <label htmlFor={`${id}outTime`}>Leaves Halifax at<input {...field('outTime')} type="time" /></label>
        <label htmlFor={`${id}back`}>Flight home<input {...field('back')} placeholder="For example LH 1391" maxLength={80} /></label>
        <label htmlFor={`${id}backTime`}>Leaves at<input {...field('backTime')} type="time" /></label>
        <label htmlFor={`${id}cost`}>What you paid for both of you<input {...field('cost')} inputMode="numeric" placeholder="In dollars" /></label>
        <button className="btn">Put it on our plan</button>
      </form>
    </details>
  );
}
