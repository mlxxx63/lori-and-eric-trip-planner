import { GIFT } from '@/config';
import styles from './letter.module.css';

/** Their photos live only in public/photos, which is not in the public code. A copy built without them has none. */
export const PHOTOS = process.env.NEXT_PUBLIC_PHOTOS === 'yes';

/** The card that comes with the present. */
export function Letter() {
  return (
    <section id="note" className={`page ${styles.letter}`} aria-labelledby="note-title">
      <div className={styles.card} data-photos={PHOTOS || undefined}>
        {PHOTOS && <img src="/photos/together.webp" width={880} height={1100} alt="Lori and Eric smiling together on a steep cobbled street" />}
        <div>
          <h2 id="note-title">A note for you</h2>
          {GIFT.letter.map((line) => <p key={line} className={styles.line}>{line}</p>)}
          {GIFT.from && <p className={styles.from}>{GIFT.from}</p>}
          {PHOTOS && (
            <div className={styles.snaps}>
              <img src="/photos/times-square.webp" width={480} height={600} alt="An evening out in Times Square" />
              <img src="/photos/lunch.webp" width={480} height={600} alt="Lunch on a patio in a Blue Jays cap" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
