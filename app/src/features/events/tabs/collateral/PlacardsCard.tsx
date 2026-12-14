import { FileText } from 'lucide-react';
import styles from './collateral.module.css';

export function PlacardsCard() {
  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <div className={styles.cardTitleWrap}>
          <FileText className={styles.cardIcon} size={22} />
          <h3 className={styles.cardTitle}>Auction placards</h3>
        </div>
        <span className={styles.badge}>Not saved</span>
      </header>
      <p className={styles.cardDescription} style={{ marginTop: '0.75rem' }}>
        No auction lots are recorded here. Placards are not prepared until lots are saved on the
        event.
      </p>
    </article>
  );
}
