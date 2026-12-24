'use client';

import { ChevronDown, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CityTabs } from '@/components/CityTabs';
import { PageTop } from '@/components/PageTop';
import { CITIES } from '@/lib/data';
import { formatDate, isSummer } from '@/lib/dates';
import { formatCad, formatLocal, roundCad, toCad, type Rates } from '@/lib/money';
import { checklistFor, practical } from '@/lib/practical';
import { setCheck, useStore } from '@/lib/store';
import { trainBetween } from '@/lib/travel';
import { CITY_IDS, type CityId, type LocalCurrency, type Trip } from '@/lib/types';
import { Phrases } from './Phrases';
import styles from './know.module.css';

const PARTS = [
  { id: 'checklist', label: 'Before you go' },
  { id: 'trains', label: 'Trains' },
  { id: 'airports', label: 'In each city' },
  { id: 'passports', label: 'Passports' },
  { id: 'tips', label: 'Handy to know' },
];

const site = (url: string) => new URL(url).host.replace(/^www\./, '');

function Source({ url, children }: { url: string; children?: React.ReactNode }) {
  return (
    <a className={styles.source} href={url} target="_blank" rel="noreferrer">
      {children ?? `From ${site(url)}`} <ExternalLink size={15} aria-hidden="true" />
    </a>
  );
}

/** Titles that say enough on their own, and open for the rest. */
function Notes({ list }: { list: { id: string; title: string; body: string; sourceUrl: string }[] }) {
  return (
    <div className={styles.notes}>
      {list.map((n) => (
        <details key={n.id}>
          <summary>{n.title}<ChevronDown size={20} aria-hidden="true" /></summary>
          <p>{n.body}</p>
          <Source url={n.sourceUrl} />
        </details>
      ))}
    </div>
  );
}

export function KnowView() {
  const ready = useStore('ready');
  const trip = useStore('trip');
  const rates = useStore('rates');
  const asked = useSearchParams().get('city');
  const [picked, setPicked] = useState<CityId | null>(null);
  const order: readonly CityId[] = trip?.route.legs.map((l) => l.city) ?? CITY_IDS;
  const city = picked ?? order.find((c) => c === asked) ?? order[0];
  const season = trip ? (isSummer(trip.route.start) ? 'july' : 'march') : null;

  // The parts are only drawn once the saved trip is known, which is after the browser looked for #trains
  useEffect(() => {
    if (ready && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [ready]);

  return (
    <>
      <PageTop title="Good to know" focus={city}>
        <p>Trains, tickets, money, border rules and a few words to say. We looked everything up on {formatDate(practical.checkedOn, 'day')}, so check prices again closer to the day.</p>
      </PageTop>
      {ready && (
        <div className={`page ${styles.columns}`}>
          <nav className={styles.contents} aria-label="On this page">
            {PARTS.map((p) => <a key={p.id} href={`#${p.id}`}>{p.label}</a>)}
          </nav>
          <div>
            <Checklist trip={trip} season={season} />
            <Trains order={order} all={!trip} rates={rates} />

            <section id="airports" aria-labelledby="city-title">
              <h2 id="city-title">In each city</h2>
              <div className={styles.tabs}><CityTabs cities={order} city={city} onCity={setPicked} /></div>
              <InCity key={city} city={city} rates={rates} />
            </section>

            <section id="passports" aria-labelledby="passports-title">
              <h2 id="passports-title">Passports and the border</h2>
              <Notes list={practical.entry.filter((e) => !season || e.appliesTo === 'both' || e.appliesTo === season)} />
            </section>

            <section id="tips" aria-labelledby="tips-title">
              <h2 id="tips-title">Handy to know</h2>
              <Notes list={practical.tips.filter((t) => !t.city && !(season === 'march' && t.id === 'july-heat'))} />
            </section>
          </div>
        </div>
      )}
    </>
  );
}

function Checklist({ trip, season }: { trip: Trip | null; season: 'march' | 'july' | null }) {
  const list = checklistFor(season);
  const done = trip ? list.filter((c) => trip.checks[c.id]?.on).length : 0;
  return (
    <section id="checklist" aria-labelledby="checklist-title">
      <h2 id="checklist-title">Before you go</h2>
      <p className={styles.lead}>
        {trip ? (done === list.length ? 'All done. Have a wonderful time.' : `${done} of ${list.length} done.`) : <><Link href="/#dates">Pick your dates</Link> and you can tick these off as you go.</>}
      </p>
      {[...new Set(list.map((c) => c.when))].map((when, i) => {
        const things = list.filter((c) => c.when === when);
        return (
          <details key={when} className={styles.when} open={i === 0}>
            <summary>
              <h3>{when}</h3>
              <span>{trip ? `${things.filter((c) => trip.checks[c.id]?.on).length} of ${things.length} done` : `${things.length} things`}</span>
              <ChevronDown size={20} aria-hidden="true" />
            </summary>
            <ul>
              {things.map((c) => {
                const words = <span><strong>{c.text}</strong>{c.note}</span>;
                return (
                  <li key={c.id}>
                    {trip ? (
                      <label>
                        <input type="checkbox" checked={!!trip.checks[c.id]?.on} onChange={(e) => setCheck(c.id, e.target.checked)} />
                        {words}
                      </label>
                    ) : words}
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </section>
  );
}

/** Two people's fare, cheapest to usual */
function fare(from: number, usual: number, currency: LocalCurrency, rates: Rates) {
  const two = (n: number) => formatCad(roundCad(toCad(n * 2, currency, rates)));
  return `${two(from)} to ${two(usual)} for two (from ${formatLocal(from, currency)} each)`;
}

function Trains({ order, all, rates }: { order: readonly CityId[]; all: boolean; rates: Rates }) {
  const pairs: [CityId, CityId][] = order.slice(1).map((c, i) => [order[i], c]);
  if (all) pairs.push(['budapest', 'prague']);
  return (
    <section id="trains" aria-labelledby="trains-title">
      <h2 id="trains-title">Trains between the cities</h2>
      {pairs.map(([from, to]) => {
        const t = trainBetween(from, to);
        return t && (
          <article key={t.id} className={styles.train}>
            <h3>{CITIES[from].name} to {CITIES[to].name}</h3>
            <p><strong>{t.time}, with a train {t.frequency}</strong></p>
            <p>From {t.fromStation} to {t.toStation}, with {t.operators}.</p>
            <p><strong>{fare(t.fareFrom, t.fareTypical, t.currency, rates)}</strong></p>
            <p>{t.bookAhead}</p>
            <p>{t.tip}</p>
            <p className={styles.links}>
              <a className="btn small" href={t.bookUrl} target="_blank" rel="noreferrer">Book at {site(t.bookUrl)} <ExternalLink size={17} aria-hidden="true" /></a>
              <Source url={t.sourceUrl}>Seat61’s guide to this train</Source>
            </p>
          </article>
        );
      })}
    </section>
  );
}

function InCity({ city, rates }: { city: CityId; rates: Rates }) {
  const is = <T extends { city: CityId | null }>(x: T) => x.city === city;
  const airport = practical.airports.find(is)!;
  const transit = practical.transit.find(is)!;
  const money = practical.money.find(is)!;
  const phrases = practical.phrases.find(is)!;
  const price = (amount: number, currency: LocalCurrency) => (
    <><strong>{formatLocal(amount, currency)}</strong> <span>about {formatCad(roundCad(toCad(amount, currency, rates)))}</span></>
  );
  return (
    <div className={styles.city} data-city={city}>
      <h3>From the airport</h3>
      <p>{airport.best}</p>
      <ul className={styles.prices}>
        {airport.options.map((o) => (
          <li key={o.name}>
            <div><strong>{o.name}</strong><p>{o.minutes} minutes. {o.note}</p></div>
            <p className={styles.price}>{price(o.price, o.currency)}</p>
          </li>
        ))}
      </ul>
      <Source url={airport.sourceUrl} />

      <h3>Getting around</h3>
      <p>{transit.summary}</p>
      <p className={styles.senior}><strong>If you’re 60 or over:</strong> {transit.seniorNote}</p>
      <ul className={styles.prices}>
        {transit.passes.map((p) => (
          <li key={p.name}>
            <div><strong>{p.name}</strong><p>{p.note}</p></div>
            <p className={styles.price}>{price(p.price, p.currency)}</p>
          </li>
        ))}
      </ul>
      <p>{transit.watchOut}</p>
      <Source url={transit.sourceUrl} />

      <h3>Paying and tipping</h3>
      <p>{money.summary}</p>
      <p>{money.tipping}</p>
      <p>{money.watchOut}</p>
      <Source url={money.sourceUrl} />

      <Phrases {...phrases} />

      {practical.tips.filter(is).map((t) => (
        <div key={t.id}>
          <h3>{t.title}</h3>
          <p>{t.body}</p>
          <Source url={t.sourceUrl} />
        </div>
      ))}
    </div>
  );
}
