'use client';

import { ArrowRight, CalendarPlus, Check, Printer, QrCode, TrainFront } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { Cloth } from '@/components/cloth/Cloth';
import { useWords } from '@/components/cloth/useWords';
import { Hem } from '@/components/Hem';
import { Letter } from '@/components/Letter';
import { Rosette } from '@/components/Rosette';
import { GIFT } from '@/config';
import { estimate, stayDates } from '@/lib/budget';
import { CITIES, climateFor } from '@/lib/data';
import { formatDate, formatRange, isSummer, today } from '@/lib/dates';
import { saveCalendar } from '@/lib/ics';
import { formatCad } from '@/lib/money';
import { checklistFor } from '@/lib/practical';
import { setCheck, useStore } from '@/lib/store';
import { buildDays, daysUntil, homeDate, itemsOn, liveItems } from '@/lib/trip';
import type { Trip } from '@/lib/types';
import styles from './triphome.module.css';

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Boxes are for ticking. These fill up by themselves, so they are drawn as a ring. */
function Progress({ done, of }: { done: number; of: number }) {
  if (done >= of) return <span className={styles.full}><Check size={20} aria-hidden="true" /></span>;
  return (
    <svg className={styles.ring} viewBox="0 0 30 30" aria-hidden="true">
      <circle cx="15" cy="15" r="11.5" />
      {done > 0 && <circle cx="15" cy="15" r="11.5" pathLength={100} strokeDasharray={`${(done / of) * 100} 100`} />}
    </svg>
  );
}

export function TripHome({ trip }: { trip: Trip }) {
  const rates = useStore('rates');
  const now = today();
  const { start, legs } = trip.route;
  const home = homeDate(trip.route);
  const until = daysUntil(start, now);
  const days = buildDays(trip.route);
  const here = days.find((d) => d.date === now);
  const words = useRef<HTMLDivElement>(null);
  const space = useWords(words);

  const stays = stayDates(trip);
  const open = legs.filter((l) => !trip.stays[l.city] || trip.stays[l.city]!.deleted).map((l) => CITIES[l.city].name);
  const planned = new Set(liveItems(trip).map((i) => i.date));
  const fillable = days.filter((d) => d.kind !== 'fly-out' && d.kind !== 'fly-home');
  const filled = fillable.filter((d) => planned.has(d.date)).length;
  const booked = !!trip.checks['book-flights']?.on;
  const checks = checklistFor(isSummer(start) ? 'july' : 'march');
  const ticked = checks.filter((c) => trip.checks[c.id]?.on).length;
  const cost = estimate(trip, rates);

  return (
    <>
      <section className={`on-cloth under-bar ${styles.hero}`}>
        {space && <Cloth order={['halifax', ...legs.map((l) => l.city)]} focus={here && here.kind !== 'fly-out' ? here.city : null} season={isSummer(start) ? 'july' : 'march'} artShare={0.5} river={56} clearTop={space.bottom} words={space} />}
        <div className="page">
          <div className={styles.words} ref={words}>
            {until > 0 ? (
              <h1><span className={styles.big}>{until}</span> {until === 1 ? 'day' : 'days'} until you fly</h1>
            ) : here ? (
              <h1>{here.kind === 'fly-out' ? 'Today you fly' : here.kind === 'fly-home' ? 'Today you fly home' : `You’re in ${CITIES[here.city].name}`}</h1>
            ) : (
              <h1>Welcome home, {GIFT.names}</h1>
            )}
            <p><span className="whole">{formatDate(start)}</span> to <span className="whole">{formatDate(home, 'full')}</span></p>
            <div className={styles.buttons}>
              <Link className="btn" href={here ? `/plan?day=${here.date}` : '/plan'}>{here ? 'See today’s plan' : until > 0 ? 'Plan our days' : 'Look back at our days'}</Link>
              <Link className="btn quiet" href="/dates">Change dates</Link>
            </div>
          </div>
        </div>
      </section>
      <Hem />

      <section className={`page ${styles.section}`} aria-labelledby="stops">
        <h2 id="stops">Your three stops</h2>
        <ol className={styles.stops}>
          {legs.map(({ city, nights }, i) => {
            const s = stays[city];
            const c = climateFor(city, s.from);
            const inCity = fillable.filter((d) => d.city === city);
            const stay = trip.stays[city]?.deleted ? undefined : trip.stays[city];
            const has = (slot: string) => inCity.some((d) => itemsOn(trip, d.date).some((x) => x.slot === slot));
            return (
              <li key={city} data-city={city}>
                {i > 0 && <TrainFront className={styles.train} aria-label="Then by train to" />}
                <Rosette className={styles.mark} city={city} morning={has('morning')} afternoon={has('afternoon')} evening={has('evening')} label={nights} tone="page" />
                <div>
                  <h3>{CITIES[city].name}</h3>
                  <p>{nights} {nights === 1 ? 'night' : 'nights'}, {formatRange(s.from, s.to)}</p>
                  <p className="soft">Usually {Math.round(c.high)}° by day. {inCity.filter((d) => planned.has(d.date)).length} of {inCity.length} days planned.</p>
                  <p>{stay ? <>Staying at <strong>{stay.name}</strong></> : <Link href={`/stay?city=${city}`}>Find a place to stay</Link>}</p>
                  <Link className={styles.go} href={`/plan?day=${s.from}`}>Plan {CITIES[city].name} <ArrowRight size={18} aria-hidden="true" /></Link>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <div className={`page ${styles.pair}`}>
        {until > 0 && (
          <section aria-labelledby="next">
            <h2 id="next">What’s left to do</h2>
            <ul className={styles.todo}>
              <li>
                <label>
                  <input type="checkbox" checked={booked} onChange={(e) => setCheck('book-flights', e.target.checked)} />
                  <span><strong>Book the flights</strong>{booked ? 'Done' : 'Tick this when it’s done'}</span>
                </label>
                <Link href="/flights">Flights<span className="sr-only"> for your dates</span></Link>
              </li>
              <li>
                <Progress done={legs.length - open.length} of={legs.length} />
                <span><strong>Choose where to stay</strong>{open.length ? `Still to pick: ${list(open)}` : 'All three are chosen'}</span>
                <Link href="/stay">Stays</Link>
              </li>
              <li>
                <Progress done={filled} of={fillable.length} />
                <span><strong>Fill in your days</strong>{filled} of {fillable.length} have something planned</span>
                <Link href="/plan">Days<span className="sr-only"> to plan</span></Link>
              </li>
              <li>
                <Progress done={ticked} of={checks.length} />
                <span><strong>Passports, money and packing</strong>{ticked} of {checks.length} done</span>
                <Link href="/good-to-know#checklist">Checklist</Link>
              </li>
            </ul>
          </section>
        )}
        <section aria-labelledby="cost">
          <h2 id="cost">What it might cost</h2>
          <dl className={styles.cost}>
            <div><dt>Flights for two</dt><dd>{cost.flights ? `${cost.paid ? '' : 'about '}${formatCad(cost.flights)}` : 'See Flights'}</dd></div>
            <div><dt>Places to stay</dt><dd>about {formatCad(cost.stays)}</dd></div>
            <div><dt>What you’ve planned</dt><dd>{cost.plans ? `about ${formatCad(cost.plans)}` : 'nothing yet'}</dd></div>
            <div><dt>Together</dt><dd>about {formatCad(cost.total)}</dd></div>
          </dl>
          <p className="small soft">Our estimates in Canadian dollars, before meals and extras you haven’t planned.</p>
        </section>
      </div>

      <section className={`page ${styles.section}`} aria-labelledby="know">
        <h2 id="know">Good to know</h2>
        <ul className={styles.know}>
          <li><Link href="/good-to-know#trains">Trains between the cities</Link></li>
          <li><Link href="/good-to-know#airports">Airports, tickets and tipping</Link></li>
          <li><Link href="/good-to-know#words">A few words to say</Link></li>
          <li><Link href="/good-to-know#passports">Passports and the border</Link></li>
        </ul>
      </section>

      <section className={`page ${styles.section}`} aria-labelledby="take">
        <h2 id="take">Take it with you</h2>
        <div className={styles.take}>
          <Link className="btn" href="/share"><QrCode size={21} aria-hidden="true" /> Put it on another phone</Link>
          <button className="btn quiet" onClick={() => saveCalendar(trip)}><CalendarPlus size={21} aria-hidden="true" /> Add to a calendar</button>
          <Link className="btn quiet" href="/print"><Printer size={21} aria-hidden="true" /> Print it</Link>
        </div>
      </section>

      <Letter />
    </>
  );
}
