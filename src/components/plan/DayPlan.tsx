'use client';

import { CloudRain, MapPinned, MoonStar, Plane, Plus, Sparkles, Sun, Sunrise, Thermometer, Trash2, TrainFront } from 'lucide-react';
import Link from 'next/link';
import { CITIES, climateFor } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { mapsRoute } from '@/lib/links';
import { formatCad } from '@/lib/money';
import { addItems, fromRef, refOf, removeItems, useStore } from '@/lib/store';
import { draftDay, holidayOn } from '@/lib/suggest';
import { itemsOn, liveItems, type Day } from '@/lib/trip';
import { trainBetween } from '@/lib/travel';
import { SLOTS, type Slot, type Trip } from '@/lib/types';
import { useWeather } from '@/lib/weather';
import { ItemCard } from './ItemCard';
import styles from './day.module.css';

const ICONS = { morning: Sunrise, afternoon: Sun, evening: MoonStar };
const NAMES = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

interface Props {
  trip: Trip;
  day: Day;
  days: Day[];
  target: Slot | null;
  onAdd: (slot: Slot) => void;
}

export function DayPlan({ trip, day, days, target, onAdd }: Props) {
  useStore('rates');
  const items = itemsOn(trip, day.date);
  const travel = day.kind === 'fly-out' || day.kind === 'fly-home';
  const holiday = travel ? undefined : holidayOn(day.city, day.date);
  const cost = items.reduce((n, i) => n + (i.costCad ?? 0), 0);
  const route = mapsRoute(SLOTS.flatMap((s) => itemsOn(trip, day.date, s)).flatMap((i) => refOf(i) ?? []));
  const name = formatDate(day.date, 'weekday');

  const fill = () => {
    const used = new Set(liveItems(trip).flatMap((i) => i.refId ?? []));
    const filled = new Set(items.map((i) => i.slot));
    const drafts = draftDay(day, used).filter((d) => !filled.has(d.slot));
    addItems(drafts.map((d) => fromRef(d.ref, day.date, d.slot)), `${name} is filled in. Change anything you like.`);
  };

  return (
    <section aria-labelledby="day-title">
      <div className={styles.head}>
        <h1 id="day-title">{formatDate(day.date)}</h1>
        <p className={styles.sub}>
          Day {day.number} of {days.length}
          {!travel && <>, <span className={styles.city} data-city={day.city}>{CITIES[day.city].name}</span></>}
        </p>
      </div>

      {day.kind !== 'fly-out' && <WeatherLine day={day} />}

      {holiday && (
        <div className={styles.note}>
          <h2>{holiday.title}</h2>
          <p>{holiday.blurb}</p>
        </div>
      )}
      <Travel trip={trip} day={day} />

      <ol className={styles.slots}>
        {SLOTS.map((slot) => {
          const list = items.filter((i) => i.slot === slot);
          const Icon = ICONS[slot];
          if (travel && !list.length) return null;
          return (
            <li key={slot} className={styles.slot} data-filled={list.length > 0 || undefined} data-target={target === slot || undefined} data-city={day.city}>
              <span className={styles.marker}><Icon aria-hidden="true" /></span>
              <h2>{NAMES[slot]}</h2>
              {list.length > 0 && (
                <ul className={styles.items}>
                  {itemsOn(trip, day.date, slot).map((item) => <ItemCard key={item.id} item={item} days={days} />)}
                </ul>
              )}
              {!travel && (
                <button className={`btn small quiet ${styles.add}`} onClick={() => onAdd(slot)}>
                  <Plus size={20} aria-hidden="true" /> Add to the {slot}
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {!travel && (
        <div className={styles.actions}>
          {new Set(items.map((i) => i.slot)).size < 3 && (
            <button className="btn" onClick={fill}>
              <Sparkles size={20} aria-hidden="true" /> {items.length ? 'Fill in the rest for us' : 'Fill this day for us'}
            </button>
          )}
          {route && (
            <a className="btn quiet" href={route} target="_blank" rel="noreferrer">
              <MapPinned size={20} aria-hidden="true" /> See {name} on a map
            </a>
          )}
          {items.length > 1 && (
            <button className="btn plain" onClick={() => removeItems(items.map((i) => i.id), `${name} is cleared.`)}>
              <Trash2 size={19} aria-hidden="true" /> Clear the day
            </button>
          )}
        </div>
      )}
      {cost > 0 && <p className={styles.cost}>About {formatCad(cost)} for the two of you that day, by our estimates.</p>}
    </section>
  );
}

function WeatherLine({ day }: { day: Day }) {
  const w = useWeather(day.city, day.date);
  const light = Math.round(climateFor(day.city, day.date).daylightHours * 2) / 2;
  const hours = `${Math.floor(light)}${light % 1 ? '½' : ''}`;
  return (
    <ul className={styles.weather}>
      <li><Thermometer aria-hidden="true" /> {w.from === 'forecast' ? 'Forecast' : 'Usually'} {w.high}° by day, {w.low}° at night</li>
      <li><CloudRain aria-hidden="true" /> {w.from === 'forecast' ? `${w.wet}% chance of rain` : `Rain about ${Math.max(1, Math.round(w.wet / 10))} days in 10`}</li>
      <li><Sun aria-hidden="true" /> {hours} hours of daylight</li>
    </ul>
  );
}

/** What moves them that day: a flight, a train, or landing somewhere new. */
function Travel({ trip, day }: { trip: Trip; day: Day }) {
  const city = CITIES[day.city].name;
  if (day.kind === 'stay') return null;
  if (day.kind === 'move' && day.from) {
    const train = trainBetween(day.from, day.city);
    return (
      <div className={styles.travel} data-city={day.city}>
        <TrainFront aria-hidden="true" />
        <div>
          <h2>Take the train to {city}</h2>
          <p>
            {train ? `${train.time} from ${CITIES[day.from].name}, with a train ${train.frequency}. ` : ''}
            Go in the morning and you’re there with the afternoon to spare.
          </p>
          <Link href="/good-to-know#trains">Stations, prices and booking</Link>
        </div>
      </div>
    );
  }
  if (day.kind === 'arrive') {
    return (
      <div className={styles.travel} data-city={day.city}>
        <Plane aria-hidden="true" />
        <div>
          <h2>You land in {city}</h2>
          <p>Most flights get in between 9 am and 1 pm. Keep today light: a walk, an early supper and bed.</p>
          <Link href={`/good-to-know?city=${day.city}#airports`}>Getting in from the airport</Link>
        </div>
      </div>
    );
  }
  const out = day.kind === 'fly-out';
  return (
    <div className={styles.travel} data-city={day.city}>
      <Plane aria-hidden="true" />
      <div>
        <h2>{out ? `Fly overnight to ${city}` : `Fly home from ${city}`}</h2>
        <p>
          {out
            ? 'You leave Halifax in the afternoon or evening and land the next day.'
            : 'You leave in the morning and, with the time change, land in Halifax the same evening.'}
        </p>
        <Link href="/flights">{out ? 'Flights for your dates' : 'Your flights'}</Link>
        {out && <Link href="/good-to-know#checklist">What to do before you go</Link>}
      </div>
    </div>
  );
}
