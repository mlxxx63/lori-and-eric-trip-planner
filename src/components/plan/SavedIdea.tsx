'use client';

import { Plus, Trash2 } from 'lucide-react';
import { CITIES } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { editItem, refOf, removeItems } from '@/lib/store';
import { moveTo, type Day } from '@/lib/trip';
import type { PlanItem, Slot } from '@/lib/types';
import styles from './ideas.module.css';

/** Something kept for later, or left over after the dates changed. */
export function SavedIdea({ item, day, target }: { item: PlanItem; day: Day; target: Slot | null }) {
  const ref = refOf(item);
  const to = moveTo(item, day.date, target ?? item.slot);
  return (
    <li className={`${styles.card} ${styles.plain}`} data-city={ref?.city}>
      <div className={styles.body}>
        <h3>{item.title}</h3>
        {ref && <p className={styles.facts}><span>{CITIES[ref.city].name}</span></p>}
        {item.note && <p>{item.note}</p>}
        <div className={styles.buttons}>
          <button className="btn small" onClick={() => editItem(item.id, to, `“${item.title}” is on ${formatDate(day.date, 'weekday')} ${to.slot}.`)}>
            <Plus size={20} aria-hidden="true" /> Add to {to.slot}
          </button>
          <button className="btn small plain" onClick={() => removeItems([item.id], `“${item.title}” is gone from your ideas.`)}>
            <Trash2 size={18} aria-hidden="true" /> Remove
          </button>
        </div>
      </div>
    </li>
  );
}
