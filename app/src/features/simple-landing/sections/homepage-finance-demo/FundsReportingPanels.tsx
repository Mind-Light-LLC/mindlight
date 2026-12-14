import React from 'react';
import { Check, Clock, FileCheck2, WalletCards } from 'lucide-react';

import { FUNDS, REPORT_ROWS } from './demoData';
import type { DemoState } from './useDemoState';
import styles from './panels.module.css';

/** Funds: restricted and unrestricted balances, kept apart and current. */
export function FundsPanel(): JSX.Element {
  return (
    <article className={`${styles.card} ${styles.cardPad}`}>
      <div className={styles.cardHeading}>
        <span className={styles.cardIcon}>
          <WalletCards size={14} />
        </span>
        <h4>Money with rules</h4>
        <span className={styles.cardMeta}>
          $412,800 across 6 active funds · $126,400 donor restricted
        </span>
      </div>
      <div className={styles.fundGrid}>
        {FUNDS.map((fund) => (
          <div className={styles.fundCard} key={fund.name}>
            <h5>
              {fund.name}
              <span
                className={`${styles.pill} ${
                  fund.kind === 'Donor restricted' ? styles.pillAmber : styles.pillGrey
                }`}
              >
                {fund.kind}
              </span>
            </h5>
            <p className={styles.fundAmount}>{fund.amount}</p>
            <small>{fund.share}% of total</small>
            <div className={styles.fundBar}>
              <i style={{ width: `${fund.share}%` }} />
            </div>
          </div>
        ))}
      </div>
      <p className={styles.flowSummary}>
        Restricted balances are kept out of operating cash automatically, so the Overview figure is
        always the money Christina may actually use.
      </p>
    </article>
  );
}

type ReportingPanelProps = Pick<
  DemoState,
  'packetReviewed' | 'packetProgress' | 'markPacketReviewed'
>;

/** Reporting: the board packet assembling itself from work already done. */
export function ReportingPanel({
  packetReviewed,
  packetProgress,
  markPacketReviewed,
}: ReportingPanelProps): JSX.Element {
  return (
    <article className={`${styles.card} ${styles.cardPad}`}>
      <div className={styles.cardHeading}>
        <span className={styles.cardIcon}>
          <FileCheck2 size={14} />
        </span>
        <h4>Ready to report</h4>
        <span className={styles.cardMeta}>Board packet, {packetProgress}% ready</span>
      </div>
      <div className={styles.progressTrack} aria-hidden="true">
        <i style={{ width: `${packetProgress}%` }} />
      </div>
      <div className={styles.rowList}>
        {REPORT_ROWS.map((row) => (
          <div className={styles.reportCheck} key={row.label}>
            <Check size={15} className={styles.done} />
            {row.label}
            <small>{row.note}</small>
          </div>
        ))}
        <div className={styles.reportCheck}>
          {packetReviewed ? (
            <Check size={15} className={styles.done} />
          ) : (
            <Clock size={15} className={styles.pending} />
          )}
          Board narrative, drafted by Phil
          {packetReviewed ? (
            <small>Reviewed by Christina today</small>
          ) : (
            <button
              type="button"
              className={`${styles.approveBtn} ${styles.trailing}`}
              onClick={markPacketReviewed}
            >
              Mark reviewed
            </button>
          )}
        </div>
      </div>
      <p className={styles.flowSummary}>
        The packet assembles itself from work already done. Phil drafts the narrative; nothing
        reaches the board until Christina approves it.
      </p>
    </article>
  );
}
