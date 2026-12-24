'use client';

import { useRef } from 'react';
import { Cloth } from '@/components/cloth/Cloth';
import type { Scene } from '@/components/cloth/art';
import { useWords } from '@/components/cloth/useWords';
import { isSummer } from '@/lib/dates';
import { useStore } from '@/lib/store';
import { CITY_IDS } from '@/lib/types';
import { Hem } from './Hem';
import styles from './pagetop.module.css';

/** The title of a page, printed on a short length of the same cloth. */
export function PageTop({ title, focus, children }: { title: string; focus: Scene; children?: React.ReactNode }) {
  const ready = useStore('ready');
  const trip = useStore('trip');
  const words = useRef<HTMLDivElement>(null);
  const space = useWords(words);
  return (
    <>
      <div className={`on-cloth under-bar ${styles.top}`}>
        {ready && space && (
          <Cloth
            order={['halifax', ...(trip?.route.legs.map((l) => l.city) ?? CITY_IDS)]}
            focus={focus}
            season={trip && isSummer(trip.route.start) ? 'july' : 'march'}
            artShare={0.6}
            river={26}
            clearTop={space.bottom}
            words={space}
          />
        )}
        <div className="page">
          <div className={styles.words} ref={words}>
            <h1>{title}</h1>
            {children}
          </div>
        </div>
      </div>
      <Hem />
    </>
  );
}
