import { Check, Lock, Plus, Table } from 'lucide-react';
import { StatusPill } from '@components/ui/StatusPill';
import { RECORD_SET_LABEL, type PackList } from './packModel';
import { STORE_COPY } from './storeCopy';
import { fieldSummary, firstRestrictedField, formatCount } from './storeFormat';
import type { ListMapping } from './storeMapping';
import styles from './storePane.module.css';

export interface PackListRowProps {
  list: PackList;
  mapping: ListMapping;
}

export function PackListRow({ list, mapping }: PackListRowProps) {
  const restricted = firstRestrictedField(list.fields);
  const summary = fieldSummary(list.fields);

  return (
    <li className={styles.listRow}>
      <span className={styles.listIconTile} aria-hidden="true">
        <Table size={12} aria-hidden="true" />
      </span>
      <div className={styles.listRowMain}>
        <div className={styles.listRowHead}>
          <span className={styles.listName}>{list.title}</span>
          <span className={styles.listFieldCount}>{formatCount(list.fields.length, 'field')}</span>
          {restricted ? (
            <StatusPill tone="neutral" icon={Lock} size="sm">
              {restricted.label}
            </StatusPill>
          ) : null}
        </div>
        <span className={styles.listSummary}>{summary}</span>
      </div>
      {mapping.target.kind === 'existing' ? (
        <StatusPill tone="success" icon={Check} size="md">
          {STORE_COPY.yourRecordChip(RECORD_SET_LABEL[mapping.target.recordSet])}
        </StatusPill>
      ) : (
        <StatusPill tone="neutral" icon={Plus} size="md">
          {STORE_COPY.newListChip}
        </StatusPill>
      )}
    </li>
  );
}
