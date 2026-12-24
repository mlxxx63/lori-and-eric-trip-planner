'use client';

import { useStore } from '@/lib/store';
import { SetUp } from './SetUp';
import styles from './setup.module.css';
import { Hem } from '@/components/Hem';

export function ChangeDates() {
  const ready = useStore('ready');
  const trip = useStore('trip');
  return (
    <>
      <div className={`on-cloth under-bar ${styles.slim}`} />
      <Hem />
      {ready && <SetUp trip={trip ?? undefined} alone />}
    </>
  );
}
