import type { CityId } from '@/lib/types';
import styles from './rosette.module.css';

interface Props {
  city: CityId;
  /** Which parts of the day have something in them. */
  morning?: boolean;
  afternoon?: boolean;
  evening?: boolean;
  label: React.ReactNode;
  /** "cloth" prints white on indigo, "page" prints indigo on white. */
  tone?: 'cloth' | 'page';
  className?: string;
}

const turn = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => (i / n) * 360 + offset);

/** Petals cut in each city's own shape: Hungarian tulip, Viennese laurel, Prague's cubist star. */
const PETALS: Record<CityId, { count: number; petal: React.ReactNode; tip: React.ReactNode }> = {
  budapest: {
    count: 8,
    petal: <path d="M0-19.5C-5.4-21-7-27-5.4-33.4L-2.3-30.2 0-34.6 2.3-30.2 5.4-33.4C7-27 5.4-21 0-19.5Z" />,
    tip: <circle cy="-36.6" r="2.1" />,
  },
  vienna: {
    count: 10,
    petal: <path d="M0-19.5C-5-24-4.4-30.5 0-35 4.4-30.5 5-24 0-19.5Z" />,
    tip: <rect x="-1.9" y="-38.4" width="3.8" height="3.8" />,
  },
  prague: {
    count: 8,
    petal: (
      <>
        <path d="M0-19.5-5.6-25.4 0-35.4 5.6-25.4Z" />
        <path d="M0-19.5 5.6-25.4 0-35.4Z" fill="#fff" opacity=".34" />
      </>
    ),
    tip: <path d="M0-39.4 2.4-35-2.4-35Z" />,
  },
};

/** A day. Blank ones are plain circles; each part of the day that gets a plan prints another ring. */
export function Rosette({ city, morning, afternoon, evening, label, tone = 'cloth', className = '' }: Props) {
  const { count, petal, tip } = PETALS[city];
  const any = morning || afternoon || evening;
  return (
    <span className={`${styles.rosette} ${className}`} data-city={city} data-tone={tone} data-any={any || undefined}>
      <svg viewBox="-41 -41 82 82" aria-hidden="true">
        <circle className={styles.blank} r="22" />
        {any && <circle className={styles.eye} r="14.5" />}
        {morning && (
          <g className={styles.ring}>
            {turn(count * 2).map((a) => <circle key={a} className={styles.resist} cy="-17.4" r="1.45" transform={`rotate(${a})`} />)}
          </g>
        )}
        {afternoon && (
          <g className={`${styles.ring} ${styles.dye}`}>
            {turn(count).map((a) => <g key={a} transform={`rotate(${a})`}>{petal}</g>)}
          </g>
        )}
        {evening && (
          <g className={`${styles.ring} ${styles.resist}`}>
            {turn(count, 180 / count).map((a) => <g key={a} transform={`rotate(${a})`}>{tip}</g>)}
            {!afternoon && <circle className={styles.thread} r="29" />}
          </g>
        )}
      </svg>
      <span className={styles.label}>{label}</span>
    </span>
  );
}
