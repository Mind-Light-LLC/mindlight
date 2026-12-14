import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { PhilIntakeFormFieldV1 } from '../../types';

import styles from './PhilIntakeChoiceCards.module.css';

export type PhilIntakeChoiceCardsProps = {
  field: PhilIntakeFormFieldV1;
  value: string;
  onChange: (id: string, v: string) => void;
  busy: boolean;
};

export function PhilIntakeChoiceCards({
  field: f,
  value: v,
  onChange,
  busy,
}: PhilIntakeChoiceCardsProps) {
  const opts = f.options ?? [];
  return (
    <div className={styles.wrap}>
      <div className={styles.legend}>{f.label}</div>
      <ul className={styles.list} role="radiogroup" aria-label={f.label}>
        {opts.map((opt, idx) => {
          const sel = opt.value === v && v !== '';
          return (
            <li key={`${f.id}:${opt.value || idx}`}>
              <button
                type="button"
                role="radio"
                aria-checked={sel}
                disabled={busy}
                className={`${styles.row} ${sel ? styles.rowSelected : ''}`}
                onClick={() => onChange(f.id, opt.value)}
              >
                <span className={styles.badge}>{idx + 1}</span>
                <span className={styles.labelText}>{opt.label}</span>
                <ChevronRight className={styles.chevron} aria-hidden size={18} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
