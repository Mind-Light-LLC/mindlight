import { Palette } from 'lucide-react';
import styles from './collateral.module.css';

export function CanvaComposioCard() {
  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <div className={styles.cardTitleWrap}>
          <Palette className={styles.cardIcon} size={22} />
          <h3 className={styles.cardTitle}>Canva</h3>
        </div>
        <span className={styles.badge}>Not connected</span>
      </header>
      <p className={styles.cardDescription} style={{ marginTop: '0.75rem' }}>
        Canva is not connected for this organization. This card does not sync templates or mark a
        design as saved.
      </p>
    </article>
  );
}
