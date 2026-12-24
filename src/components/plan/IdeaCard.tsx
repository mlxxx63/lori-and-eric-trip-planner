'use client';

import { Check, ChevronDown, ExternalLink, MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import { isEvent, photoSrc } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { describe, localPrice } from '@/lib/describe';
import { mapsPlace } from '@/lib/links';
import type { Rates } from '@/lib/money';
import { addItems, fromRef } from '@/lib/store';
import { slotFor } from '@/lib/suggest';
import { liveItems, type Day } from '@/lib/trip';
import type { Place, Slot, Trip, TripEvent } from '@/lib/types';
import styles from './ideas.module.css';

interface Props {
  trip: Trip;
  refItem: Place | TripEvent;
  closed: string | null;
  day: Day;
  target: Slot | null;
  rates: Rates;
}

export function IdeaCard({ trip, refItem: ref, closed, day, target, rates }: Props) {
  const [open, setOpen] = useState(false);
  const d = describe(ref, rates, day.date);
  const slot = slotFor(ref, day.date, target);
  const planned = liveItems(trip).find((i) => i.refId === ref.id && i.date);
  const here = planned?.date === day.date;
  const name = isEvent(ref) ? ref.venue : ref.name;

  return (
    <li className={styles.card} data-city={ref.city} data-closed={closed ? true : undefined}>
      {ref.photo ? (
        <img className={`${styles.photo} swatch`} src={photoSrc(ref.photo, 330)} alt="" width={132} height={132} loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <span className={`${styles.noPhoto} swatch`} aria-hidden="true" />
      )}
      <div className={styles.body}>
        <h3>{d.title}</h3>
        <p className={styles.facts}>
          <strong>{d.price}</strong>
          {[...d.facts, d.where].filter(Boolean).map((f) => <span key={f}>{f}</span>)}
        </p>
        <p>{d.blurb}</p>
        {d.unsure && <p className={styles.flag}>Date not confirmed yet</p>}
        {closed && <p className={styles.flag}>{closed}</p>}

        {open && (
          <div className={styles.details}>
            {d.local && d.local !== d.title && <p>Locally: <span className={styles.local}>{d.local}</span></p>}
            {d.details.filter(Boolean).map((t) => <p key={t}>{t}</p>)}
            {localPrice(ref) && <p>{localPrice(ref)}{d.bookAhead ? '. Book ahead.' : ''}</p>}
            <p>{ref.address}</p>
            <p className={styles.links}>
              <a href={mapsPlace(name, ref.address)} target="_blank" rel="noreferrer"><MapPin size={18} aria-hidden="true" /> Map</a>
              <a href={ref.officialUrl ?? ref.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden="true" /> {ref.officialUrl ? 'Official website' : 'Where we read about it'}</a>
            </p>
            {ref.photo && (
              <p className={styles.credit}>
                Photo: <a href={ref.photo.page} target="_blank" rel="noreferrer">{ref.photo.author}</a>, {ref.photo.licence}
              </p>
            )}
          </div>
        )}

        <div className={styles.buttons}>
          {here ? (
            <span className={styles.added}><Check size={20} aria-hidden="true" /> In your {planned!.slot}</span>
          ) : (
            <button
              className="btn small"
              onClick={() => addItems([fromRef(ref, day.date, slot)], `“${d.title}” is on ${formatDate(day.date, 'weekday')} ${slot}.`)}
            >
              <Plus size={20} aria-hidden="true" /> Add to {slot}<span className="sr-only">: {d.title}</span>
            </button>
          )}
          <button className={`btn small plain ${styles.toggle}`} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Less' : 'Details'}<span className="sr-only"> about {d.title}</span><ChevronDown size={18} aria-hidden="true" />
          </button>
        </div>
        {planned && !here && <p className={styles.elsewhere}>Already on your plan for {formatDate(planned.date)}.</p>}
      </div>
    </li>
  );
}
