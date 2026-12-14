/**
 * The frame's stale state: the face still draws, under one line that says when its data
 * last refreshed and, when the card can, a Refresh button. It is the only state that
 * keeps the face, and the only one in the warning tone, so it reads apart from loading,
 * empty, not connected and error.
 */
import { History } from 'lucide-react';
import type { CardStale } from '../CardFrame';
import styles from './stencils.module.css';

export function StaleNotice(props: { readonly stale: CardStale; readonly title: string }) {
  const { stale, title } = props;
  return (
    <div className={styles.stale} data-testid="card-stale">
      <History size={14} className={styles.staleIcon} aria-hidden="true" />
      <p className={styles.staleText}>{`Last updated ${stale.updated}.`}</p>
      {stale.refresh ? (
        <button
          type="button"
          className={styles.staleButton}
          onClick={stale.refresh}
          aria-label={`Refresh ${title}`}
        >
          Refresh
        </button>
      ) : null}
    </div>
  );
}
