'use client';

import { Plane, TrainFront } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Rosette } from '@/components/Rosette';
import { CITIES } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { itemsOn, type Day } from '@/lib/trip';
import type { Trip } from '@/lib/types';
import styles from './timeline.module.css';

interface Props {
  trip: Trip;
  days: Day[];
  selected: string;
  onSelect: (date: string) => void;
}

/** Wide enough for "Wed 10" in the text size they chose. */
const minStep = () => Math.max(72, 4 * parseFloat(getComputedStyle(document.documentElement).fontSize));
const TOP = 62;
const SWING = 11;
/** The thread weaves gently up and down, like the line in the sketch this app started from. */
const lift = (i: number) => Math.round(Math.sin(i * 1.25) * SWING);

function thread(count: number, step: number) {
  const at = (i: number) => [step * (i + 0.5), TOP + lift(i)] as const;
  let d = `M${at(0).join()}`;
  for (let i = 1; i < count; i++) {
    const [x0, y0] = at(i - 1);
    const [x1, y1] = at(i);
    const bow = i % 2 ? 15 : -15;
    d += `C${x0 + step * 0.36},${y0 + bow} ${x1 - step * 0.36},${y1 - bow} ${x1},${y1}`;
  }
  return d;
}

export function Timeline({ trip, days, selected, onSelect }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(72);
  const [settled, setSettled] = useState(false);

  useLayoutEffect(() => {
    const el = scroller.current!;
    const fit = () => setStep(Math.max(minStep(), Math.min(112, el.clientWidth / days.length)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [days.length]);

  // Keep the chosen day in view. The first time it should already be there, without sliding.
  useEffect(() => {
    const el = scroller.current!;
    const i = days.findIndex((d) => d.date === selected);
    if (i >= 0) el.scrollTo({ left: step * (i + 0.5) - el.clientWidth / 2, behavior: settled ? 'smooth' : 'auto' });
    setSettled(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, step, days.length]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const next = days[days.findIndex((d) => d.date === selected) + by];
    if (!by || !next) return;
    e.preventDefault();
    onSelect(next.date);
    scroller.current?.querySelector<HTMLElement>(`[data-date="${next.date}"]`)?.focus({ preventScroll: true });
  };

  return (
    <div className={styles.scroller} ref={scroller}>
      <div className={styles.legs} style={{ width: step * days.length, paddingInline: step }} aria-hidden="true">
        {trip.route.legs.map((l) => (
          <span key={l.city} style={{ width: step * l.nights }}>
            <b data-city={l.city} style={{ marginLeft: Math.max(4, (step - 66) / 2) }}>{CITIES[l.city].name}</b>
          </span>
        ))}
      </div>
      <div className={styles.strip} style={{ width: step * days.length }} onKeyDown={onKeyDown}>
        <svg className={styles.thread} width={step * days.length} height={TOP * 2} aria-hidden="true">
          <path d={thread(days.length, step)} />
        </svg>
        {days.map((d, i) => {
          const items = itemsOn(trip, d.date);
          const has = (slot: string) => items.some((x) => x.slot === slot);
          const travel = d.kind === 'fly-out' || d.kind === 'fly-home';
          const what = travel ? (d.kind === 'fly-out' ? 'flight out' : 'flight home') : CITIES[d.city].name;
          return (
            <button
              key={d.date}
              className={styles.day}
              style={{ width: step, animationDelay: `${120 + i * 55}ms` }}
              data-date={d.date}
              aria-pressed={d.date === selected}
              onClick={() => onSelect(d.date)}
            >
              <span className="sr-only">Day {travel && d.number} </span>
              <span className={styles.bead} style={{ translate: `0 ${lift(i)}px` }}>
                {d.kind === 'move' && <TrainFront className={styles.train} aria-hidden="true" />}
                <Rosette
                  city={d.city}
                  morning={has('morning')}
                  afternoon={has('afternoon')}
                  evening={has('evening')}
                  label={travel ? <Plane aria-hidden="true" style={d.kind === 'fly-home' ? { transform: 'scaleX(-1)' } : undefined} /> : d.number}
                />
              </span>
              <span className={styles.date}>{formatDate(d.date, 'weekdayShort')} {Number(d.date.slice(8))}</span>
              <span className="sr-only">, {what}, {items.length ? `${items.length} planned` : 'nothing planned yet'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
