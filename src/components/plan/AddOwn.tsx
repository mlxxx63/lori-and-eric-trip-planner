'use client';

import { MapPin, Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { CITIES } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { mapsPlace } from '@/lib/links';
import { searchPlaces, type Found } from '@/lib/search';
import { addItems } from '@/lib/store';
import type { Day } from '@/lib/trip';
import type { Slot } from '@/lib/types';
import styles from './ideas.module.css';

/** Anything they found themselves: search for a real place, or just type it in. */
export function AddOwn({ day, target }: { day: Day; target: Slot | null }) {
  const id = useId();
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState<Found | null>(null);
  const [slot, setSlot] = useState<Slot>(target ?? 'afternoon');
  const [time, setTime] = useState('');
  const [cost, setCost] = useState('');
  const [link, setLink] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  const [state, setState] = useState<'idle' | 'looking' | 'none' | 'down'>('idle');
  const city = CITIES[day.city].name;

  useEffect(() => { if (target) setSlot(target); }, [target]);

  useEffect(() => {
    const text = title.trim();
    if (text.length < 3 || picked) {
      setFound([]);
      setState('idle');
      return;
    }
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      setState('looking');
      try {
        const list = await searchPlaces(day.city, text, AbortSignal.any([stop.signal, AbortSignal.timeout(8000)]));
        setFound(list);
        setState(list.length ? 'idle' : 'none');
      } catch {
        if (!stop.signal.aborted) { setFound([]); setState('down'); }
      }
    }, 450);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [title, picked, day.city]);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name) return;
    const site = link.trim() && (/^https?:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`);
    addItems(
      [{
        date: day.date, slot, title: name, time: time || null,
        note: picked?.address ?? '',
        costCad: cost ? Number(cost) : null,
        url: site || (picked ? mapsPlace(picked.name, picked.address) : null),
      }],
      `“${name}” is on ${formatDate(day.date, 'weekday')} ${slot}.`,
    );
    setTitle(''); setPicked(null); setTime(''); setCost(''); setLink('');
  };

  return (
    <form className={styles.own} onSubmit={add}>
      <label htmlFor={`${id}q`}>What would you like to add?</label>
      <div className={styles.searchBox}>
        <Search size={20} aria-hidden="true" />
        <input
          id={`${id}q`} className="field" required maxLength={120} autoComplete="off" enterKeyHint="search"
          placeholder={`A place in ${city}, or anything at all`}
          value={title}
          onChange={(e) => { setTitle(e.target.value); setPicked(null); }}
        />
      </div>
      {picked && <p className={styles.pickedAt}><MapPin size={18} aria-hidden="true" /> {picked.address || city}</p>}
      <div aria-live="polite">
        {state === 'looking' && <p className={styles.hint}>Looking around {city}…</p>}
        {state === 'none' && <p className={styles.hint}>No match on the map, and that’s fine. You can still add it as you typed it.</p>}
        {state === 'down' && <p className={styles.hint}>The map search isn’t answering right now. You can still add it as you typed it.</p>}
        {found.length > 0 && !picked && (
          <ul className={styles.found} aria-label="Matching places">
            {found.map((f) => (
              <li key={`${f.lat}${f.lng}${f.name}`}>
                <button type="button" onClick={() => { setPicked(f); setTitle(f.name); setFound([]); }}>
                  <strong>{f.name}</strong><span>{f.address}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.fields}>
        <label htmlFor={`${id}s`}>
          Part of the day
          <select id={`${id}s`} className="field" value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
            <option value="morning">Morning</option>
            <option value="afternoon">Afternoon</option>
            <option value="evening">Evening</option>
          </select>
        </label>
        <label htmlFor={`${id}t`}>Time, if there is one<input id={`${id}t`} className="field" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        <label htmlFor={`${id}c`}>Cost for two, in dollars<input id={`${id}c`} className="field" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, ''))} /></label>
        <label htmlFor={`${id}l`}>Web link, if you have one<input id={`${id}l`} className="field" inputMode="url" autoCapitalize="none" value={link} onChange={(e) => setLink(e.target.value)} /></label>
      </div>
      <button className="btn" disabled={!title.trim()}>Add to {formatDate(day.date, 'weekday')}</button>
    </form>
  );
}
