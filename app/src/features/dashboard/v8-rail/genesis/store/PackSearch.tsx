import type { RefObject } from 'react';
import { Search } from 'lucide-react';
import { STORE_COPY } from './storeCopy';
import styles from './storePane.module.css';

export interface PackSearchProps {
  value: string;
  onChange: (value: string) => void;
  resultCount: number;
  inputRef?: RefObject<HTMLInputElement | null>;
}

export function PackSearch({ value, onChange, resultCount, inputRef }: PackSearchProps) {
  return (
    <div className={styles.searchWrap}>
      <Search size={14} aria-hidden="true" className={styles.searchIcon} />
      <label className={styles.srOnly} htmlFor="genesis-store-search">
        {STORE_COPY.searchLabel}
      </label>
      <input
        ref={inputRef}
        id="genesis-store-search"
        type="search"
        className={styles.searchInput}
        value={value}
        placeholder={STORE_COPY.searchLabel}
        aria-label={STORE_COPY.searchLabel}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value.length > 0) {
            event.preventDefault();
            event.stopPropagation();
            onChange('');
          }
        }}
      />
      <span role="status" className={styles.srOnly}>
        {STORE_COPY.srResultsCount(resultCount)}
      </span>
    </div>
  );
}
