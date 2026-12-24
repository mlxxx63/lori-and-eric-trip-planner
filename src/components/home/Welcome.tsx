'use client';

import { useRef, useSyncExternalStore } from 'react';
import { Cloth } from '@/components/cloth/Cloth';
import { useWords } from '@/components/cloth/useWords';
import { Hem } from '@/components/Hem';
import { Letter } from '@/components/Letter';
import { GIFT } from '@/config';
import { today } from '@/lib/dates';
import type { SeasonId } from '@/lib/flights';
import { SEASONS } from './season';
import styles from './welcome.module.css';

const isChristmas = () => {
  const d = today().slice(5);
  return d >= '12-20' || d <= '01-06';
};

interface Props {
  season: SeasonId;
  onSeason: (s: SeasonId) => void;
  /** The cloth waits until we know there is no saved trip to show instead. */
  live: boolean;
}

export function Welcome({ season, onSeason, live }: Props) {
  // Built ahead of time for Christmas morning, corrected in the browser the rest of the year
  const christmas = useSyncExternalStore(() => () => {}, isChristmas, () => true);
  const words = useRef<HTMLDivElement>(null);
  const space = useWords(words);
  const river = space && space.height > 760 ? 76 : 52;

  return (
    <>
      <section className={`on-cloth under-bar ${styles.hero}`} data-live={live || undefined}>
        {live && space && <Cloth order={['halifax', 'budapest', 'vienna', 'prague']} focus={null} season={season} artShare={0.44} river={river} clearTop={space.bottom} words={space} reveal />}
        <div className="page">
          <div className={styles.words} ref={words}>
            <h1>{christmas ? `${GIFT.greeting},` : 'Hello,'} {GIFT.names}</h1>
            <p className={styles.note}>{GIFT.note}</p>
            <fieldset className={styles.choice}>
              <legend>When would you like to go?</legend>
              {Object.values(SEASONS).map((s) => (
                <label key={s.id}>
                  <input type="radio" name="season" value={s.id} checked={season === s.id} onChange={() => onSeason(s.id)} />
                  <span>
                    <strong>{s.name}</strong>
                    {s.line}
                  </span>
                </label>
              ))}
            </fieldset>
            <div className={styles.actions}>
              <a className={`btn ${styles.next}`} href="#dates">Choose the day you leave</a>
              <a className="btn quiet" href="#note">Read your note</a>
            </div>
          </div>
        </div>
      </section>
      <Hem />
      <Letter />
    </>
  );
}
