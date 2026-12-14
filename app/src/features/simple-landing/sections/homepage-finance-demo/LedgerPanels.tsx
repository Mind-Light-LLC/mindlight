import React from 'react';
import { Check, CircleDollarSign, ReceiptText } from 'lucide-react';

import { GIFTS, INBOX_ITEMS, MATCHING_COUNT, monogram } from './demoData';
import type { DemoState } from './useDemoState';
import styles from './panels.module.css';

type MoneyInPanelProps = Pick<DemoState, 'receipts' | 'sendReceipt'>;

/** Money In: the arrival ledger, with the receipt each gift is owed. */
export function MoneyInPanel({ receipts, sendReceipt }: MoneyInPanelProps): JSX.Element {
  return (
    <article className={`${styles.card} ${styles.cardPad}`}>
      <div className={styles.cardHeading}>
        <span className={styles.cardIcon}>
          <CircleDollarSign size={14} />
        </span>
        <h4>Money arriving</h4>
        <span className={styles.cardMeta}>$184,260 received this quarter</span>
      </div>
      <div className={styles.rowList}>
        {GIFTS.map((gift) => {
          const sent = receipts.has(gift.id);
          return (
            <div className={styles.rowItem} key={gift.id}>
              <span className={styles.rowTile}>{monogram(gift.name)}</span>
              <div className={styles.rowMain}>
                <strong>
                  {gift.name}
                  <span className={`${styles.pill} ${sent ? styles.pillGreen : styles.pillAmber}`}>
                    {sent ? 'Receipt sent' : 'Receipt owed'}
                  </span>
                </strong>
                <small>{gift.detail}</small>
              </div>
              <span className={styles.rowAmount}>{gift.amount}</span>
              {sent ? (
                <span className={styles.approvedMark}>
                  <Check size={14} /> Sent
                </span>
              ) : (
                <button
                  type="button"
                  className={styles.receiptBtn}
                  onClick={() => sendReceipt(gift.id)}
                >
                  Send receipt
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className={styles.flowSummary}>
        Receipts carry thanks, never an ask. Phil drafts each one from the gift record and Christina
        approves the first of every template.
      </p>
    </article>
  );
}

type SpendingPanelProps = Pick<DemoState, 'approved' | 'approve' | 'remainingApprovals'>;

/**
 * Spending: the inbox of staged matches. Approving files the expense to its
 * program and fund and never moves money; clearing the last one lands on an
 * honest empty state rather than a count stuck at zero.
 */
export function SpendingPanel({
  approved,
  approve,
  remainingApprovals,
}: SpendingPanelProps): JSX.Element {
  const open = INBOX_ITEMS.filter((item) => !approved.has(item.id));
  return (
    <article className={`${styles.card} ${styles.cardPad}`}>
      <div className={styles.cardHeading}>
        <span className={styles.cardIcon}>
          <ReceiptText size={14} />
        </span>
        <h4>Spending inbox</h4>
        {remainingApprovals > 0 ? (
          <span className={styles.warnPill}>{remainingApprovals} to confirm</span>
        ) : (
          <span className={`${styles.pill} ${styles.pillGreen} ${styles.trailing}`}>
            Inbox clear
          </span>
        )}
      </div>
      {open.length > 0 ? (
        <div className={styles.rowList}>
          {open.map((item) => (
            <div className={styles.rowItem} key={item.id}>
              <span className={styles.rowTile}>{monogram(item.vendor)}</span>
              <div className={styles.rowMain}>
                <strong>{item.vendor}</strong>
                <small>{item.detail}</small>
              </div>
              <span className={styles.rowAmount}>{item.amount}</span>
              <button
                type="button"
                className={styles.approveBtn}
                onClick={() => approve(item.id)}
                aria-label={`Approve ${item.vendor} match`}
              >
                Approve match
              </button>
            </div>
          ))}
          <p className={styles.flowSummary}>
            {MATCHING_COUNT} more charges are still being matched by Phil. Confirming a match files
            the expense to its program and fund; it never moves money.
          </p>
        </div>
      ) : (
        <div className={styles.emptyWell}>
          <div>
            <h5>Inbox clear</h5>
            <p>
              Every charge is coded to a vendor, program, and fund. Phil keeps matching as new ones
              land.
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
