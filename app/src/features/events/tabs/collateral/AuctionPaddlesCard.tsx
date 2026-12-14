import { Layers } from 'lucide-react';
import styles from './collateral.module.css';

interface AuctionPaddlesCardProps {
  eventTitle?: string;
}

export function AuctionPaddlesCard({ eventTitle }: AuctionPaddlesCardProps) {
  const title = eventTitle?.trim() || 'Event title not set';

  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <div className={styles.cardTitleWrap}>
          <Layers className={styles.cardIcon} size={22} />
          <h3 className={styles.cardTitle}>Auction paddles</h3>
        </div>
        <span className={styles.badge}>Not saved</span>
      </header>
      <p className={styles.cardDescription} style={{ marginTop: '0.75rem' }}>
        No paddle numbers are saved for {title}. A print file is not available until those numbers
        are on the event.
      </p>
    </article>
  );
}
