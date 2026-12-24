import Link from 'next/link';
import { Hem } from './Hem';
import { Rosette } from './Rosette';
import styles from './notrip.module.css';

export function NoTrip({ title, text }: { title: string; text: string }) {
  return (
    <>
      <div className={`on-cloth ${styles.empty}`}>
        <div className="page">
          <div className={styles.row} aria-hidden="true">
            <Rosette city="budapest" label="1" />
            <Rosette city="budapest" label="2" />
            <Rosette city="vienna" label="3" />
            <Rosette city="prague" label="4" />
          </div>
          <h1>{title}</h1>
          <p>{text}</p>
          <Link className="btn" href="/#dates">Pick our dates</Link>
        </div>
      </div>
      <Hem />
    </>
  );
}
