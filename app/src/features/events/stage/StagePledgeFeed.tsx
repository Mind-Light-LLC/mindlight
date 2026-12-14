import React from 'react';
import { Link } from 'react-router';
import { QrCode } from 'lucide-react';
import styles from './eventStage.module.css';

export interface StagePledge {
  id: string;
  paddleNumber: string;
  donorName: string;
  amount: number;
  timestamp: string;
  level?: string;
}

interface StagePledgeFeedProps {
  pledges: StagePledge[];
  eventId?: string;
}

export function StagePledgeFeed({ pledges, eventId }: StagePledgeFeedProps) {
  return (
    <>
      <article className={styles.tickerSection}>
        <div className={styles.cardHeader}>
          <span className={styles.cardTitle}>Live Paddle & Pledge Stream</span>
          <span className={styles.feedLiveIndicator}>● Instant Feed</span>
        </div>

        <div className={styles.tickerList}>
          {pledges.length === 0 ? (
            <p className={styles.qrSubtext}>No pledges have come in on this stage.</p>
          ) : null}
          {pledges.map((item) => (
            <div key={item.id} className={styles.tickerItem}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <span className={styles.paddleChip}>#{item.paddleNumber}</span>
                <div>
                  <div className={styles.donorName}>{item.donorName}</div>
                  <div className={styles.qrSubtext}>
                    {item.level || 'Paddle Pledge'} • {item.timestamp}
                  </div>
                </div>
              </div>
              <div className={styles.bidAmount}>+${item.amount.toLocaleString()}</div>
            </div>
          ))}
        </div>
      </article>

      <footer className={styles.qrFooter}>
        <div className={styles.qrCallout}>
          <div className={styles.qrContainer}>
            <QrCode size={48} />
          </div>
          <div>
            <div className={styles.qrInstruction}>No giving code is saved for this event</div>
            <div className={styles.qrSubtext}>
              Pledges show up here only when they are sent to this stage. This icon is not a giving
              code.
            </div>
          </div>
        </div>

        <Link to={`/map?event=${eventId || ''}`} className={styles.publicPageLink}>
          Open Public Event Page →
        </Link>
      </footer>
    </>
  );
}
