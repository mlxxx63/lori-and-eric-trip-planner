'use client';

import { CalendarCheck2, X } from 'lucide-react';
import { useState } from 'react';
import { CITIES } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { useStore } from '@/lib/store';
import { eventsOn, isResearched, placesFor, toSlot } from '@/lib/suggest';
import { ideas as savedIdeas, type Day } from '@/lib/trip';
import type { Place, Slot, Trip, TripEvent } from '@/lib/types';
import { AddOwn } from './AddOwn';
import { IdeaCard } from './IdeaCard';
import { SavedIdea } from './SavedIdea';
import styles from './ideas.module.css';

export type Tab = 'on' | 'see' | 'eat' | 'evening' | 'daytrip' | 'saved' | 'own';

interface Props {
  trip: Trip;
  day: Day;
  target: Slot | null;
  onTarget: (slot: Slot | null) => void;
  tab: Tab;
  onTab: (tab: Tab) => void;
}

const FIRST = 6;

export function Ideas({ trip, day, target, onTarget, tab, onTab }: Props) {
  const rates = useStore('rates');
  const [all, setAll] = useState(false);
  const city = CITIES[day.city];
  const events = eventsOn(day.city, day.date);
  const saved = savedIdeas(trip);
  const weekday = formatDate(day.date, 'weekday');

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'on', label: 'What’s on', count: events.length },
    { id: 'see', label: 'See and do' },
    { id: 'eat', label: 'Food' },
    { id: 'evening', label: 'Evenings' },
    { id: 'daytrip', label: 'Day trips' },
    ...(saved.length ? [{ id: 'saved' as const, label: 'Saved', count: saved.length }] : []),
    { id: 'own', label: 'Add your own' },
  ];
  const open = tabs.some((t) => t.id === tab) ? tab : 'on';

  const list: { ref: Place | TripEvent; closed: string | null }[] =
    open === 'on' ? events.map((ref) => ({ ref, closed: null }))
    : open === 'saved' || open === 'own' ? []
    : placesFor(day.city, day.date, open).map((x) => ({ ref: x.place, closed: x.closed }));
  // While they are filling one part of the day, what suits it comes first
  const sorted = target ? [...list].sort((a, b) => Number(toSlot(b.ref.slot, target) === target) - Number(toSlot(a.ref.slot, target) === target)) : list;
  const shown = all ? sorted : sorted.slice(0, FIRST);

  return (
    <section aria-labelledby="ideas-title">
      <h2 id="ideas-title" className={styles.title}>Ideas for {weekday} in {city.name}</h2>
      {target && (
        <p className={styles.target}>
          <CalendarCheck2 size={20} aria-hidden="true" /> Adding to {weekday} {target}
          <button onClick={() => onTarget(null)}>Any time instead<X size={16} aria-hidden="true" /></button>
        </p>
      )}
      <div className={styles.tabs} role="group" aria-label="Kinds of ideas">
        {tabs.map((t) => (
          <button key={t.id} aria-pressed={open === t.id} onClick={() => { onTab(t.id); setAll(false); }}>
            {t.label}{t.count ? <span className={styles.count}>{t.count}</span> : null}
          </button>
        ))}
      </div>

      {open === 'own' && <AddOwn day={day} target={target} />}
      {open === 'saved' && <ul className={styles.list}>{saved.map((i) => <SavedIdea key={i.id} item={i} day={day} target={target} />)}</ul>}
      {open === 'on' && !events.length && (
        <p className={styles.none}>
          {isResearched(day.date)
            ? `We didn’t find a dated event in ${city.name} for this ${weekday}. The other tabs have plenty for any day.`
            : `We looked up events for March and early July 2027, and this date is outside both.`}{' '}
          <a href={city.calendar} target="_blank" rel="noreferrer">See {city.name}’s official calendar</a>
        </p>
      )}
      <ul className={styles.list}>
        {shown.map(({ ref, closed }) => <IdeaCard key={ref.id} trip={trip} refItem={ref} closed={closed} day={day} target={target} rates={rates} />)}
      </ul>
      {sorted.length > shown.length && (
        <button className={`btn quiet ${styles.more}`} onClick={() => setAll(true)}>Show {sorted.length - shown.length} more</button>
      )}
    </section>
  );
}
