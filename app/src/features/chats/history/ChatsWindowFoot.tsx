import { useState } from 'react';
import { ChatsDeleteConfirm } from './ChatsDeleteConfirm';
import type { ChatsHistoryView } from './chatsHistoryModel';
import styles from './chatsWindow.module.css';

export interface ChatsWindowFootProps {
  view: ChatsHistoryView;
  archivedCount: number;
  /** Threads this seat owns, archived included: what Clear history deletes. */
  ownedCount: number;
  onChooseView: (view: ChatsHistoryView) => void;
  /** Delete every thread this seat owns; absent when this seat cannot. */
  onClearHistory?: () => Promise<{ error: Error | null }>;
}

function conversationsWord(count: number): string {
  return count === 1 ? '1 conversation' : `${count} conversations`;
}

/**
 * The Chats window's foot: what this seat can see, the way into Archived, and
 * Clear history. Clearing deletes only the threads this seat started; a
 * teammate's thread shared with the org stays, and the confirm says so.
 */
export function ChatsWindowFoot({
  view,
  archivedCount,
  ownedCount,
  onChooseView,
  onClearHistory,
}: ChatsWindowFootProps) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (confirming && onClearHistory) {
    const clear = async () => {
      setBusy(true);
      setError(null);
      const result = await onClearHistory();
      setBusy(false);
      if (result.error) {
        setError('Nothing was deleted. Check your connection, then try again.');
        return;
      }
      setConfirming(false);
    };
    return (
      <footer className={styles.foot}>
        <ChatsDeleteConfirm
          message={`Delete all ${conversationsWord(ownedCount)} you started, archived ones too? Conversations teammates shared with you stay.`}
          confirmLabel="Delete all"
          busy={busy}
          error={error}
          onCancel={() => {
            setConfirming(false);
            setError(null);
          }}
          onConfirm={() => void clear()}
        />
      </footer>
    );
  }

  return (
    <footer className={styles.foot}>
      <span className={styles.footNote}>
        You see the conversations your seat can see. Picking one opens it in Phil.
      </span>
      <span className={styles.footActions}>
        {view === 'archived' ? (
          <button type="button" className={styles.link} onClick={() => onChooseView('active')}>
            Back to chats
          </button>
        ) : archivedCount > 0 ? (
          <button type="button" className={styles.link} onClick={() => onChooseView('archived')}>
            Archived ({archivedCount})
          </button>
        ) : null}
        {onClearHistory && ownedCount > 0 ? (
          <button
            type="button"
            className={`${styles.link} ${styles.linkDanger}`}
            onClick={() => setConfirming(true)}
          >
            Clear history
          </button>
        ) : null}
      </span>
    </footer>
  );
}
