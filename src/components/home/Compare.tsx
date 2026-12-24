'use client';

import { useStore } from '@/lib/store';
import { areas, findRef, isEvent, photoSrc } from '@/lib/data';
import { eventDates } from '@/lib/describe';
import { cheapest, FLIGHTS_CHECKED, type SeasonId } from '@/lib/flights';
import { formatDate } from '@/lib/dates';
import { formatCad, roundCad, toCad, type Rates } from '@/lib/money';
import type { TripEvent } from '@/lib/types';
import { CITIES } from '@/lib/data';
import { SEASONS } from './season';
import styles from './compare.module.css';

const SIDES = ['march', 'july'] as const;

function apartments(season: SeasonId, rates: Rates) {
  const nightly = areas.flatMap((a) => (season === 'march' ? a.nightlyEURMarch : a.nightlyEURJuly) ?? []).map((n) => roundCad(toCad(n, 'EUR', rates)));
  return `${formatCad(Math.min(...nightly))} to ${formatCad(Math.max(...nightly))}`;
}

export function Compare({ season, onSeason }: { season: SeasonId; onSeason: (s: SeasonId) => void }) {
  const rates = useStore('rates');
  const saving = Math.round((cheapest('july').totalCad - cheapest('march').totalCad) / 50) * 50;
  const rows: { label: string; of: (s: SeasonId) => string }[] = [
    { label: 'Weather', of: (s) => SEASONS[s].weather },
    { label: 'Daylight', of: (s) => SEASONS[s].daylight },
    { label: 'Flights for two', of: (s) => SEASONS[s].flights },
    { label: 'An apartment, per night', of: (s) => apartments(s, rates) },
    { label: 'Crowds', of: (s) => SEASONS[s].crowds },
    { label: 'What’s on', of: (s) => SEASONS[s].on },
    { label: 'Worth knowing', of: (s) => SEASONS[s].mind },
  ];
  const [first, ...rest] = SEASONS[season].highlights.map((id) => findRef(id)).filter((e): e is TripEvent => !!e && isEvent(e));

  return (
    <section className={`page ${styles.section}`} aria-labelledby="compare-title">
      <h2 id="compare-title">March or July?</h2>
      <p className={styles.lead}>
        There’s no wrong answer. March is about {formatCad(saving)} cheaper to fly and has the full concert season. July has long warm evenings outdoors.
      </p>

      <div className={styles.table} role="table" aria-label="March and July side by side">
        <div role="row" className={styles.headRow}>
          <span role="columnheader" className="sr-only">What</span>
          {SIDES.map((s) => (
            <span role="columnheader" key={s} data-on={season === s || undefined}>{SEASONS[s].name}</span>
          ))}
        </div>
        {rows.map((r) => (
          <div role="row" key={r.label}>
            <span role="rowheader">{r.label}</span>
            {SIDES.map((s) => <span role="cell" key={s} data-on={season === s || undefined}>{r.of(s)}</span>)}
          </div>
        ))}
      </div>
      <p className={styles.source}>
        Flights are real tickets for two from Halifax, priced on Google Flights on {formatDate(FLIGHTS_CHECKED, 'day')}. Weather is the average of the last ten years. Apartments are our estimates.
      </p>

      {first && (
        <div className={styles.highlights}>
          <h3>{season === 'march' ? 'What you’d catch in March' : 'What you’d catch in July'}</h3>
          <div className={styles.spread} key={season}>
            <Highlight event={first} big />
            <ul>{rest.map((e) => <li key={e.id}><Highlight event={e} /></li>)}</ul>
          </div>
          <a
            href="#compare-title"
            className={styles.other}
            onClick={(e) => { e.preventDefault(); onSeason(season === 'march' ? 'july' : 'march'); }}
          >
            {season === 'march' ? 'Show July instead' : 'Show March instead'}
          </a>
        </div>
      )}
    </section>
  );
}

function Highlight({ event, big }: { event: TripEvent; big?: boolean }) {
  return (
    <article className={big ? styles.big : styles.small} data-city={event.city}>
      {event.photo && <img src={photoSrc(event.photo, big ? 960 : 330)} alt="" className="swatch" referrerPolicy="no-referrer" />}
      <div>
        <h4>{event.title}</h4>
        <p className={styles.when}><span>{CITIES[event.city].name}</span> {eventDates(event)}</p>
        {big && <p>{event.blurb}</p>}
      </div>
    </article>
  );
}
