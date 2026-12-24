import { Check } from 'lucide-react';
import { CITIES } from '@/lib/data';
import type { CityId } from '@/lib/types';
import styles from './citytabs.module.css';

interface Props {
  cities: readonly CityId[];
  city: CityId;
  onCity: (city: CityId) => void;
  /** Cities with a tick beside them, and what the tick means. */
  done?: (city: CityId) => boolean;
  doneLabel?: string;
}

export function CityTabs({ cities, city, onCity, done, doneLabel }: Props) {
  return (
    <div className={styles.cities} role="group" aria-label="City">
      {cities.map((c) => (
        <button key={c} data-city={c} aria-pressed={c === city} onClick={() => onCity(c)}>
          {CITIES[c].name}{done?.(c) && <Check size={20} aria-label={doneLabel} />}
        </button>
      ))}
    </div>
  );
}
