import React from 'react';
import { Minus } from 'lucide-react';
import { STORE_SHARING_COPY, pluralize } from './storeSharingCopy';
import type { StoreRemovedItem } from './storeSharingTypes';
import styles from './storeSharing.module.css';

export interface RemovedListProps {
  items: readonly StoreRemovedItem[];
}

export const RemovedList: React.FC<RemovedListProps> = ({ items }) => (
  <div>
    <div className={styles.removedHead}>
      <h4 className={styles.removedTitle}>{STORE_SHARING_COPY.removedHeading}</h4>
      <span className={styles.removedCount}>{pluralize(items.length, 'item')}</span>
    </div>

    {items.length === 0 ? (
      <p className={styles.removedEmpty}>{STORE_SHARING_COPY.removedEmpty}</p>
    ) : (
      <ul className={styles.removedList}>
        {items.map((item) => (
          <li key={item.id} className={styles.removedItem}>
            <span aria-hidden="true" className={styles.removedCircle}>
              <Minus size={11} strokeWidth={2.4} />
            </span>
            <div>
              <span className={styles.removedItemTitle}>
                <span className={styles.srOnly}>Removed: </span>
                <s>{item.title}</s>
              </span>
              <p className={styles.removedItemReason}>{item.reason}</p>
            </div>
          </li>
        ))}
      </ul>
    )}
  </div>
);
