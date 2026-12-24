'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { addDays, formatDate, weekday } from '@/lib/dates';
import styles from './calendar.module.css';

const shift = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

interface Props {
  start: string;
  end: string;
  /** Nothing before this can be picked. */
  min: string;
  onPick: (date: string) => void;
}

/** Tap the day you leave. The days you are away are shaded through to the day you are home. */
export function Calendar({ start, end, min, onPick }: Props) {
  const [month, setMonth] = useState(start.slice(0, 7));
  const first = `${month}-01`;
  const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  // Weeks start on Sunday here, as they do on calendars at home
  const cells = [...Array<null>(weekday(first)).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <div className={styles.calendar}>
      <div className={styles.top}>
        <button type="button" onClick={() => setMonth(shift(month, -1))} disabled={month <= min.slice(0, 7)} aria-label="Month before"><ChevronLeft aria-hidden="true" /></button>
        <p aria-live="polite">{formatDate(first, 'month')}</p>
        <button type="button" onClick={() => setMonth(shift(month, 1))} aria-label="Month after"><ChevronRight aria-hidden="true" /></button>
      </div>
      <table>
        <thead>
          <tr>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <th key={d} scope="col">{d}</th>)}</tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {Array.from({ length: 7 }, (_, i) => week[i] ?? null).map((date, i) =>
                date ? (
                  <td key={date} data-away={(date >= start && date <= end) || undefined} data-edge={date === start ? 'start' : date === end ? 'end' : undefined}>
                    <button type="button" disabled={date < min} aria-pressed={date === start} aria-label={`${formatDate(date, 'full')}${date === start ? ', the day you leave' : date === end ? ', the day you are home' : ''}`} onClick={() => onPick(date)}>
                      {Number(date.slice(8))}
                    </button>
                  </td>
                ) : (
                  <td key={i} />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
