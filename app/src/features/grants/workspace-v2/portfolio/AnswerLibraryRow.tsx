import React from 'react';
import { GRANT_WORKSPACE_TOKENS as T, URGENT, URGENT_SOFT } from '../grantWorkspaceTokens';
import type { AnswerLibraryEntry } from './answerLibraryModel';
import styles from './answerLibrary.module.css';

export interface AnswerLibraryRowProps {
  entry: AnswerLibraryEntry;
  busy?: boolean;
  selected?: boolean;
  onSelect: (id: string) => void;
  onAbandon: (id: string) => void;
  onRestore: (id: string) => void;
}

const AnswerLibraryRow: React.FC<AnswerLibraryRowProps> = ({
  entry,
  busy = false,
  selected = false,
  onSelect,
  onAbandon,
  onRestore,
}) => {
  const retired = Boolean(entry.supersededAt);
  const metaParts: string[] = [];
  if (typeof entry.wordCount === 'number' && entry.wordCount > 0) {
    metaParts.push(`${entry.wordCount} ${entry.wordCount === 1 ? 'word' : 'words'}`);
  }
  if (typeof entry.reuseCount === 'number' && entry.reuseCount > 0) {
    metaParts.push(
      `Reused in ${entry.reuseCount} ${entry.reuseCount === 1 ? 'application' : 'applications'}`,
    );
  }
  if (entry.stale && !retired) {
    metaParts.push('Phil flags it stale after 6 months.');
  }
  return (
    <li className={styles.row} data-selected={selected}>
      <button
        type="button"
        className={styles.selection}
        aria-pressed={selected}
        aria-label={`Select answer: ${entry.label}`}
        onClick={() => onSelect(entry.id)}
      >
        <span className={styles.rowTitle}>{entry.label}</span>
        <span className={styles.excerpt}>{entry.text}</span>
        {metaParts.length > 0 && (
          <span className={styles.muted} style={{ fontSize: '0.74rem' }}>
            {metaParts.join(' · ')}
          </span>
        )}
      </button>
      <div className={styles.rowActions}>
        {entry.stale && !retired && (
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 650,
              padding: '0.15rem 0.45rem',
              borderRadius: '999px',
              background: URGENT_SOFT,
              color: URGENT,
              fontFamily: T.font,
            }}
          >
            Stale
          </span>
        )}
        <span className={styles.muted}>{retired ? 'Retired' : 'Available for reuse'}</span>
        <button
          type="button"
          className={styles.action}
          disabled={busy}
          onClick={() => (retired ? onRestore(entry.id) : onAbandon(entry.id))}
        >
          {retired ? 'Restore for reuse' : 'Retire answer'}
        </button>
      </div>
    </li>
  );
};
export default AnswerLibraryRow;
