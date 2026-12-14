import React from 'react';
import { ArrowRight, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { SealedPacketReceipt } from '@api/domains/network/magicPacketApi';
import styles from './magicPacket.module.css';

export interface SealedPacketReceiptListProps {
  receipts: readonly SealedPacketReceipt[];
  revokingThreadId?: string | null;
  onRevokeAccess: (receipt: SealedPacketReceipt) => Promise<void> | void;
}

function renderReceiptTrail(receipt: SealedPacketReceipt): JSX.Element {
  if (receipt.stage === 'revoked') {
    return (
      <div className={styles.trailRow} aria-label="Delivery status revoked">
        <span className={styles.trailStepRevoked}>
          <XCircle size={12} aria-hidden="true" />
          Access revoked
        </span>
      </div>
    );
  }
  if (receipt.stage === 'expired') {
    return (
      <div className={styles.trailRow} aria-label="Delivery status expired">
        <span className={styles.trailStepRevoked}>
          <Clock size={12} aria-hidden="true" />
          Link expired
        </span>
      </div>
    );
  }

  const openedDone = receipt.stage === 'opened' || receipt.stage === 'replied';
  const repliedDone = receipt.stage === 'replied';
  return (
    <div className={styles.trailRow} aria-label={`Delivery trail: ${receipt.stage}`}>
      <span className={styles.trailStepDone}>
        <CheckCircle2 size={12} aria-hidden="true" />
        Sent
      </span>
      <ArrowRight size={12} aria-hidden="true" />
      <span className={openedDone ? styles.trailStepDone : styles.trailStep}>
        <CheckCircle2 size={12} aria-hidden="true" />
        Opened
      </span>
      <ArrowRight size={12} aria-hidden="true" />
      <span className={repliedDone ? styles.trailStepDone : styles.trailStep}>
        <CheckCircle2 size={12} aria-hidden="true" />
        Replied
      </span>
    </div>
  );
}

export const SealedPacketReceiptList: React.FC<SealedPacketReceiptListProps> = ({
  receipts,
  revokingThreadId = null,
  onRevokeAccess,
}) => {
  return (
    <section className={styles.section} aria-label="Delivery receipt trail">
      <h3 className={styles.sectionLabel}>Receipt trail</h3>
      {receipts.length === 0 ? (
        <div className={styles.emptyBox} role="status">
          No sealed packets sent yet. Sent packets appear here with Sent, Opened, and Replied
          receipts.
        </div>
      ) : (
        <ul className={styles.receiptList}>
          {receipts.map((receipt) => {
            const isInactive = receipt.stage === 'revoked' || receipt.stage === 'expired';
            const isRevoking = revokingThreadId === receipt.threadId;
            return (
              <li key={receipt.threadId} className={styles.receiptCard}>
                <div className={styles.receiptHeader}>
                  <span className={styles.receiptName}>{receipt.recipientName}</span>
                  {!isInactive ? (
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      disabled={isRevoking}
                      onClick={() => onRevokeAccess(receipt)}
                    >
                      <XCircle size={13} aria-hidden="true" />
                      <span>{isRevoking ? 'Revoking...' : 'Revoke Access'}</span>
                    </button>
                  ) : null}
                </div>
                <span className={styles.segmentHint}>
                  {receipt.deliveryMode === 'live_time_bounded_room'
                    ? 'Live Time-Bounded Room'
                    : 'Frozen PDF Snapshot'}
                  {receipt.recipientEmail ? ` | ${receipt.recipientEmail}` : ''}
                </span>
                {renderReceiptTrail(receipt)}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
