import type { Metadata } from 'next';
import { PageTop } from '@/components/PageTop';
import { events, places, refTitle } from '@/lib/data';
import styles from './credits.module.css';

export const metadata: Metadata = { title: 'Photos and sources' };

const SOURCES = [
  { name: 'Weather', by: 'Open-Meteo', url: 'https://open-meteo.com/' },
  { name: 'Finding places', by: 'Photon and OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright' },
  { name: 'Exchange rates', by: 'European Central Bank, by way of Frankfurter', url: 'https://frankfurter.dev/' },
  { name: 'Flight prices', by: 'Google Flights', url: 'https://www.google.com/travel/flights' },
];

export default function Page() {
  // The same picture can stand for a concert hall and a concert in it
  const photos = [...new Map([...places, ...events].flatMap((x) => (x.photo ? [[x.photo.page, { title: refTitle(x), ...x.photo }] as const] : []))).values()];
  return (
    <>
      <PageTop title="Photos and sources" focus="vienna">
        <p>The photos come from Wikimedia Commons, where people share them for everyone to use. Thank you to every one of them.</p>
      </PageTop>
      <div className={`page ${styles.columns}`}>
        <section aria-labelledby="photos">
          <h2 id="photos">Photos</h2>
          <ul className={styles.list}>
            {photos.map((p) => (
              <li key={p.page}>
                <a href={p.page} target="_blank" rel="noreferrer">{p.title}</a>
                <span>{p.author}, {p.licence}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="sources">
          <h2 id="sources">Live information</h2>
          <ul className={styles.list}>
            {SOURCES.map((s) => (
              <li key={s.name}>
                <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a>
                <span>{s.by}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
