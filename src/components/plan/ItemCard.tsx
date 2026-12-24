'use client';

import { Clock, ExternalLink, MapPin, PencilLine, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { CITIES, isEvent, photoSrc } from '@/lib/data';
import { formatDate, formatTime } from '@/lib/dates';
import { mapsPlace } from '@/lib/links';
import { formatCad } from '@/lib/money';
import { editItem, refOf, removeItems } from '@/lib/store';
import { moveTo, type Day } from '@/lib/trip';
import type { PlanItem, Slot } from '@/lib/types';
import styles from './item.module.css';

export function ItemCard({ item, days }: { item: PlanItem; days: Day[] }) {
  const [editing, setEditing] = useState(false);
  const ref = refOf(item);
  const venue = ref ? (isEvent(ref) ? ref.venue : ref.area) : null;
  const map = ref ? mapsPlace(isEvent(ref) ? ref.venue : ref.name, ref.address) : null;

  return (
    <li className={styles.item}>
      <div className={styles.row}>
        {ref?.photo && <img className={styles.photo} src={photoSrc(ref.photo, 250)} alt="" width={76} height={76} loading="lazy" referrerPolicy="no-referrer" />}
        <div className={styles.text}>
          <h3>{item.title}</h3>
          <p className={styles.meta}>
            {item.time && <strong><Clock size={16} aria-hidden="true" /> {formatTime(item.time)}</strong>}
            {venue && venue !== item.title && <span>{venue}</span>}
            {item.costCad !== null && <span>{item.costCad ? `${formatCad(item.costCad)} for two` : 'Free'}</span>}
          </p>
          {ref && isEvent(ref) && !item.time && ref.timeNote && <p className={styles.meta}>{ref.timeNote}</p>}
          {item.note && <p className={styles.note}>{item.note}</p>}
        </div>
      </div>
      {editing ? (
        <Edit item={item} days={days} onDone={() => setEditing(false)} />
      ) : (
        <div className={styles.tools}>
          <button onClick={() => setEditing(true)}><PencilLine aria-hidden="true" /> Change<span className="sr-only"> {item.title}</span></button>
          {map && <a href={map} target="_blank" rel="noreferrer"><MapPin aria-hidden="true" /> Map<span className="sr-only"> for {item.title}</span></a>}
          {item.url && <a href={item.url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" /> Website<span className="sr-only"> for {item.title}</span></a>}
          <button onClick={() => removeItems([item.id], `“${item.title}” is off your plan.`)}><Trash2 aria-hidden="true" /> Remove<span className="sr-only"> {item.title}</span></button>
        </div>
      )}
    </li>
  );
}

function Edit({ item, days, onDone }: { item: PlanItem; days: Day[]; onDone: () => void }) {
  const id = useId();
  const [date, setDate] = useState(item.date);
  const [slot, setSlot] = useState<Slot>(item.slot);
  const [time, setTime] = useState(item.time ?? '');
  const [note, setNote] = useState(item.note);
  const [cost, setCost] = useState(item.costCad?.toString() ?? '');

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = cost.trim() === '' ? null : Number(cost);
    const moved = date !== item.date;
    editItem(
      item.id,
      { ...(moved && time === (item.time ?? '') ? moveTo(item, date, slot) : { date, slot, time: time || null }), note: note.trim(), costCad: amount !== null && Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : amount === null ? null : item.costCad },
      moved ? `“${item.title}” moved to ${date ? formatDate(date) : 'your saved ideas'}.` : `“${item.title}” is updated.`,
    );
    onDone();
  };

  return (
    <form className={styles.edit} onSubmit={save}>
      <label htmlFor={`${id}d`}>
        Day
        <select id={`${id}d`} className="field" value={date} onChange={(e) => setDate(e.target.value)} autoFocus>
          {days.map((d) => <option key={d.date} value={d.date}>{formatDate(d.date, 'short')}, {CITIES[d.city].name}</option>)}
          <option value="">Save for later, no day yet</option>
        </select>
      </label>
      <label htmlFor={`${id}s`}>
        Part of the day
        <select id={`${id}s`} className="field" value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
          <option value="morning">Morning</option>
          <option value="afternoon">Afternoon</option>
          <option value="evening">Evening</option>
        </select>
      </label>
      <label htmlFor={`${id}t`}>
        Time, if there is one
        <input id={`${id}t`} className="field" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <label htmlFor={`${id}c`}>
        Cost for two, in dollars
        <input id={`${id}c`} className="field" inputMode="numeric" pattern="[0-9]*" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d]/g, ''))} />
      </label>
      <label htmlFor={`${id}n`} className={styles.wide}>
        Note to yourselves
        <textarea id={`${id}n`} className="field" rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Booking number, who to ask for, what to bring" />
      </label>
      <div className={styles.wide}>
        <button className="btn small">Save</button>
        <button type="button" className="btn small plain" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
