import { Users } from 'lucide-react';
import styles from './collateral.module.css';

export function TableTentsCard() {
  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <div className={styles.cardTitleWrap}>
          <Users className={styles.cardIcon} size={22} />
          <h3 className={styles.cardTitle}>Name badges and table tents</h3>
        </div>
        <span className={styles.badge}>Not saved</span>
      </header>
      <p className={styles.cardDescription} style={{ marginTop: '0.75rem' }}>
        No guest list is on this card. Badges and table tents are not prepared until guests are
        recorded for the event.
      </p>
    </article>
  );
}
