import { useEffect, useRef, type KeyboardEvent } from 'react';
import styles from './chatsWindow.module.css';

export interface ChatsDeleteConfirmProps {
  /** What will be deleted, said plainly; the "cannot be undone" line follows it. */
  message: string;
  confirmLabel: string;
  busy?: boolean;
  /** Why the last attempt failed; nothing was deleted when this shows. */
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * The one confirm step before a delete, drawn in place of what it deletes rather
 * than as a second modal over the Chats window. Focus lands on Cancel so an
 * Enter pressed out of habit keeps the history, and Escape backs out of the
 * confirm without closing the window.
 */
export function ChatsDeleteConfirm({
  message,
  confirmLabel,
  busy = false,
  error = null,
  onCancel,
  onConfirm,
}: ChatsDeleteConfirmProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || busy) return;
    event.preventDefault();
    event.stopPropagation();
    onCancel();
  };

  return (
    <div className={styles.confirm} role="group" aria-label={confirmLabel} onKeyDown={onKeyDown}>
      <p className={styles.confirmText}>
        {message} This cannot be undone.
        {error ? (
          <span className={styles.confirmError} role="alert">
            {error}
          </span>
        ) : null}
      </p>
      <div className={styles.confirmActions}>
        <button
          ref={cancelRef}
          type="button"
          className={styles.confirmCancel}
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </button>
        <button type="button" className={styles.confirmDelete} onClick={onConfirm} disabled={busy}>
          {busy ? 'Deleting' : confirmLabel}
        </button>
      </div>
    </div>
  );
}
