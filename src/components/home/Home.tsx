'use client';

import { useState } from 'react';
import { useStore } from '@/lib/store';
import type { SeasonId } from '@/lib/flights';
import { Compare } from './Compare';
import { SetUp } from './SetUp';
import { TripHome } from './TripHome';
import { Welcome } from './Welcome';

export function Home() {
  const ready = useStore('ready');
  const trip = useStore('trip');
  const [season, setSeason] = useState<SeasonId>('march');
  if (ready && trip) return <TripHome trip={trip} />;
  return (
    <div className="before-trip">
      <Welcome season={season} onSeason={setSeason} live={ready} />
      <Compare season={season} onSeason={setSeason} />
      <SetUp key={season} season={season} />
    </div>
  );
}
