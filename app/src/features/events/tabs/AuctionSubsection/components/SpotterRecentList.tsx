import React from 'react';
import { RotateCcw } from 'lucide-react';
import styles from './spotterConsole.module.css';

export interface SpotterEntry {
  id: string;
  paddleNumber: string;
  donorName: string;
  amount: number;
  timestamp: string;
}

interface SpotterRecentListProps {
  recentBids: SpotterEntry[];
  onUndo: (id: string) => void;
}

export function SpotterRecentList({ recentBids, onUndo }: SpotterRecentListProps) {
  if (recentBids.length === 0) return null;

  return (
    <div className={styles.recentSection}>
      <div className={styles.recentTitle}>RECORDED THIS SESSION ({recentBids.length})</div>
      <div className={styles.recentList}>
        {recentBids.map((bid) => (
          <div key={bid.id} className={styles.recentItem}>
            <div>
              <span className={styles.recentPaddle}>#{bid.paddleNumber}</span>
              <span className={styles.recentAmount}>${bid.amount.toLocaleString()}</span>
              <span className={styles.recentTimestamp}>({bid.timestamp})</span>
            </div>
            <button type="button" onClick={() => onUndo(bid.id)} className={styles.undoBtn}>
              <RotateCcw size={13} /> Undo
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
