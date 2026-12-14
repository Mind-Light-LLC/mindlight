import { Lock } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import v8Styles from '../../v8Rail.module.css';
import { STORE_COPY } from './storeCopy';
import styles from './storePane.module.css';

export function SharedLoadingState() {
  return (
    <SurfaceState
      state="loading"
      shape="rows"
      lines={3}
      label={STORE_COPY.loadingLabel}
      surface="light"
      size="sm"
    />
  );
}

export function SharedErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <SurfaceState
      state="error"
      message={STORE_COPY.sharedError}
      retry={onRetry}
      retryLabel={STORE_COPY.retry}
      surface="light"
      size="sm"
    />
  );
}

export function SharedEmptyState() {
  return <p className={styles.sharedNote}>{STORE_COPY.sharedEmpty}</p>;
}

export function SharedRestrictedState() {
  return (
    <div className={styles.restrictedBox}>
      <Lock size={14} aria-hidden="true" className={styles.restrictedIcon} />
      <div>
        <p className={styles.restrictedTitle}>{STORE_COPY.restrictedTitle}</p>
        <p className={styles.restrictedBody}>{STORE_COPY.restrictedBody}</p>
      </div>
    </div>
  );
}

export function NoSearchMatchState({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className={styles.emptyMatch}>
      <span>{STORE_COPY.noSearchMatch(query)}</span>
      <button type="button" className={v8Styles.btnSm} onClick={onClear}>
        {STORE_COPY.clearSearch}
      </button>
    </div>
  );
}

export function NothingSelectedState() {
  return <div className={styles.emptyPreview}>{STORE_COPY.nothingSelected}</div>;
}
