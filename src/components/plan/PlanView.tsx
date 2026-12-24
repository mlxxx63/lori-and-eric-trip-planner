'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Cloth } from '@/components/cloth/Cloth';
import { Hem } from '@/components/Hem';
import { NoTrip } from '@/components/NoTrip';
import { CITIES } from '@/lib/data';
import { formatDate, isSummer, today } from '@/lib/dates';
import { useMedia } from '@/lib/media';
import { lookAt, useStore } from '@/lib/store';
import { buildDays, liveItems, type Day } from '@/lib/trip';
import type { Slot, Trip } from '@/lib/types';
import { DayPlan } from './DayPlan';
import { Ideas, type Tab } from './Ideas';
import { Timeline } from './Timeline';
import styles from './plan.module.css';

/** Today while they are away, otherwise the first day that still needs a plan. */
function openingDay(days: Day[], trip: Trip): Day {
  const now = days.find((d) => d.date === today());
  if (now) return now;
  const planned = new Set(liveItems(trip).map((i) => i.date));
  return days.find((d) => d.kind !== 'fly-out' && d.kind !== 'fly-home' && !planned.has(d.date)) ?? days[1];
}

export function PlanView() {
  const ready = useStore('ready');
  const trip = useStore('trip');
  if (!ready) return <div className={`on-cloth under-bar ${styles.waiting}`} aria-busy="true" />;
  if (!trip) return <NoTrip title="Your days will unroll here" text="Pick the day you leave and we’ll lay out the whole trip, one circle for each day." />;
  return <Planner trip={trip} />;
}

function Planner({ trip }: { trip: Trip }) {
  const wanted = useSearchParams().get('day');
  const days = useMemo(() => buildDays(trip.route), [trip.route]);
  // Worked out once, so filling a day in doesn't jump them to the next one
  const [opening] = useState(() => openingDay(days, trip).date);
  const day = days.find((d) => d.date === wanted) ?? days.find((d) => d.date === opening) ?? days[1];
  const [target, setTarget] = useState<Slot | null>(null);
  const [tab, setTab] = useState<Tab>('on');
  const ideas = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    lookAt(day.date);
    return () => lookAt(null);
  }, [day.date]);

  const select = (date: string, scroll = false) => {
    window.history.replaceState(null, '', `/plan?day=${date}`);
    setTarget(null);
    if (scroll) top.current?.scrollIntoView({ block: 'start' });
  };
  const addTo = (slot: Slot) => {
    setTarget(slot);
    setTab(slot === 'evening' ? 'evening' : 'see');
    ideas.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    ideas.current?.focus({ preventScroll: true });
  };

  const wide = useMedia('(min-width: 861px)');
  const at = days.indexOf(day);
  const before = days[at - 1];
  const after = days[at + 1];
  const travel = day.kind === 'fly-out' || day.kind === 'fly-home';

  return (
    <>
      <div className={`on-cloth under-bar ${styles.cloth}`}>
        <div className={styles.band}>
          <Cloth
            order={['halifax', ...trip.route.legs.map((l) => l.city)]}
            focus={day.kind === 'fly-out' ? 'halifax' : day.city}
            season={isSummer(trip.route.start) ? 'july' : 'march'}
            artShare={0.95}
            river={30}
            clearTop={wide ? 74 : 62}
          />
        </div>
        <div className="page">
          <Timeline trip={trip} days={days} selected={day.date} onSelect={select} />
        </div>
      </div>
      <Hem />

      <div className={`page ${styles.columns}`} ref={top} data-travel={travel || undefined}>
        <div>
          <DayPlan trip={trip} day={day} days={days} onAdd={addTo} target={target} />
          <nav className={styles.around} aria-label="Days">
            {before && (
              <button className="btn quiet" onClick={() => select(before.date, true)}>
                <ArrowLeft size={20} aria-hidden="true" /> {formatDate(before.date, 'short')}
              </button>
            )}
            {after && (
              <button className="btn" onClick={() => select(after.date, true)}>
                {formatDate(after.date, 'short')}{after.city !== day.city && <span className={styles.where}>{CITIES[after.city].name}</span>} <ArrowRight size={20} aria-hidden="true" />
              </button>
            )}
          </nav>
        </div>
        {!travel && (
          <div ref={ideas} tabIndex={-1} className={styles.ideas}>
            <Ideas key={day.date} trip={trip} day={day} target={target} onTarget={setTarget} tab={tab} onTab={setTab} />
          </div>
        )}
      </div>
    </>
  );
}
