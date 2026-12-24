'use client';

import { Check, ExternalLink, MapPin } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useId, useState } from 'react';
import { CityTabs } from '@/components/CityTabs';
import { PageTop } from '@/components/PageTop';
import { stayDates } from '@/lib/budget';
import { areas, CITIES, places } from '@/lib/data';
import { formatRange, isSummer } from '@/lib/dates';
import { airbnb, booking, mapsPlace } from '@/lib/links';
import { formatCad, nightlyCad, roundCad, toCad } from '@/lib/money';
import { setStay, useStore } from '@/lib/store';
import { CITY_IDS, type CityId, type Place, type Trip } from '@/lib/types';
import styles from './stay.module.css';

const LEVEL = { value: 'Good value', mid: 'Mid-range', treat: 'A treat' };

/** Before they have picked dates, prices and links use our suggested March trip. */
const SAMPLE: Record<CityId, { from: string; to: string }> = {
  budapest: { from: '2027-03-10', to: '2027-03-15' },
  vienna: { from: '2027-03-15', to: '2027-03-19' },
  prague: { from: '2027-03-19', to: '2027-03-23' },
};

export function StayView() {
  const ready = useStore('ready');
  const trip = useStore('trip');
  const asked = useSearchParams().get('city');
  const order = trip?.route.legs.map((l) => l.city) ?? [...CITY_IDS];
  const chosen = (c: CityId) => trip?.stays[c] && !trip.stays[c]!.deleted;
  const [picked, setPicked] = useState<CityId | null>(null);
  const city = picked ?? order.find((c) => c === asked) ?? order.find((c) => !chosen(c)) ?? order[0];

  return (
    <>
      <PageTop title="Places to stay" focus={city}>
        <p>Good neighbourhoods and a few hotels in each city. The Airbnb and Booking links open with {trip ? 'your dates' : 'sample dates'} and two adults filled in.</p>
      </PageTop>
      <div className="page">
        <div className={styles.cities}>
          <CityTabs cities={order} city={city} onCity={setPicked} done={(c) => ready && !!chosen(c)} doneLabel="chosen" />
        </div>
        {ready && <City key={city} city={city} trip={trip} />}
      </div>
    </>
  );
}

function City({ city, trip }: { city: CityId; trip: Trip | null }) {
  const rates = useStore('rates');
  const mine = trip && stayDates(trip)[city];
  const { from, to } = mine ?? SAMPLE[city];
  const july = isSummer(from);
  const name = CITIES[city].name;
  const stay = trip?.stays[city]?.deleted ? undefined : trip?.stays[city];
  const hotels = places.filter((p) => p.city === city && p.kind === 'hotel');

  return (
    <div data-city={city} className={styles.city}>
      {mine && <p className={styles.when}>{mine.nights} {mine.nights === 1 ? 'night' : 'nights'} in {name}, {formatRange(from, to)}</p>}
      {stay && (
        <div className={styles.chosen}>
          <div>
            <h2>You’re staying at {stay.name}</h2>
            {stay.note && <p>{stay.note}</p>}
            {stay.url && <a href={stay.url} target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden="true" /> Open its page</a>}
          </div>
          <button className="btn small quiet" onClick={() => setStay(city, null, `${stay.name} is off your plan.`)}>Choose something else</button>
        </div>
      )}

      <section aria-labelledby="areas">
        <h2 id="areas">Where to look for an apartment</h2>
        <ul className={styles.areas}>
          {areas.filter((a) => a.city === city).map((a) => {
            const eur = july ? a.nightlyEURJuly : a.nightlyEURMarch;
            return (
              <li key={a.id}>
                <h3>{a.name}</h3>
                {eur && <p className={styles.price}>About {formatCad(roundCad(toCad(eur, 'EUR', rates)))} a night</p>}
                <p>{a.why}</p>
                <p className="soft">{a.watchOut}</p>
                <div className={styles.links}>
                  <a className="btn small" href={airbnb(a.searchText, from, to)} target="_blank" rel="noreferrer">Airbnb<span className="sr-only"> in {a.name}</span> <ExternalLink size={17} aria-hidden="true" /></a>
                  <a className="btn small quiet" href={booking(a.searchText, from, to)} target="_blank" rel="noreferrer">Booking.com<span className="sr-only"> in {a.name}</span> <ExternalLink size={17} aria-hidden="true" /></a>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="small soft">Nightly prices are our estimates for a whole apartment for two. The real price shows when you open the link.</p>
      </section>

      <section aria-labelledby="hotels">
        <h2 id="hotels">Hotels we’d look at</h2>
        <ul className={styles.hotels}>
          {hotels.map((h) => <Hotel key={h.id} h={h} city={city} july={july} from={from} to={to} canPick={!!trip} picked={stay?.refId === h.id} />)}
        </ul>
      </section>

      {trip && !stay && <Own city={city} name={name} />}
    </div>
  );
}

function Hotel({ h, city, july, from, to, canPick, picked }: { h: Place; city: CityId; july: boolean; from: string; to: string; canPick: boolean; picked: boolean }) {
  const rates = useStore('rates');
  const nightly = nightlyCad(h, july, rates);
  const link = h.officialUrl ?? booking(`${h.name}, ${CITIES[city].name}`, from, to);
  return (
    <li>
      <div>
        <h3>{h.name}</h3>
        <p className={styles.price}>{nightly ? `About ${formatCad(nightly)} a night` : 'Check the price'}{h.level && <span>{LEVEL[h.level]}</span>}<span>{h.area}</span></p>
        <p>{h.blurb}</p>
        <p className="soft">{h.tip}</p>
        <div className={styles.links}>
          {canPick && (picked ? <span className={styles.picked}><Check size={19} aria-hidden="true" /> Your choice</span> : <button className="btn small" onClick={() => setStay(city, { name: h.name, url: link, note: h.address, refId: h.id }, `You’re staying at ${h.name}.`)}>We’ll stay here<span className="sr-only">: {h.name}</span></button>)}
          <a className="btn small quiet" href={booking(`${h.name}, ${CITIES[city].name}`, from, to)} target="_blank" rel="noreferrer">See prices<span className="sr-only"> for {h.name}</span> <ExternalLink size={17} aria-hidden="true" /></a>
          <a className="btn small plain" href={mapsPlace(h.name, h.address)} target="_blank" rel="noreferrer"><MapPin size={18} aria-hidden="true" /> Map<span className="sr-only"> of {h.name}</span></a>
        </div>
      </div>
    </li>
  );
}

/** For the apartment they found themselves. */
function Own({ city, name }: { city: CityId; name: string }) {
  const id = useId();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const link = url.trim() && (/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
    setStay(city, { name: title.trim(), url: link || null, note: note.trim(), refId: null }, `You’re staying at ${title.trim()}.`);
  };
  return (
    <section aria-labelledby="own" className={styles.own}>
      <h2 id="own">Found your own place?</h2>
      <form onSubmit={save}>
        <label htmlFor={`${id}t`}>What it’s called<input id={`${id}t`} className="field" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`The apartment in ${name}`} /></label>
        <label htmlFor={`${id}u`}>Its web link<input id={`${id}u`} className="field" inputMode="url" autoCapitalize="none" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Copied from Airbnb, for example" /></label>
        <label htmlFor={`${id}n`}>Address, check-in time, anything else<textarea id={`${id}n`} className="field" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn" disabled={!title.trim()}>Save it to our plan</button>
      </form>
    </section>
  );
}
