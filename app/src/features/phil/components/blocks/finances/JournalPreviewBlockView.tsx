import React from 'react';
import { BookOpen } from 'lucide-react';
import { ApprovalBar, FinancesBlockCard } from './FinancesBlockParts';
import { formatMinor, type JournalPreviewBlock } from './financesBlockTypes';
import styles from './financesBlocks.module.css';

export interface JournalPreviewBlockViewProps {
  block: JournalPreviewBlock;
  onApprove?: (block: JournalPreviewBlock) => void;
}

/**
 * `finances.journal_preview`: the exact QuickBooks entry, line by line, with
 * each affected account's balance before and after. An unknown balance reads
 * as unknown. Posting always needs a person.
 */
export function JournalPreviewBlockView({
  block,
  onApprove,
}: JournalPreviewBlockViewProps): React.ReactElement {
  const m = (value: number | null) => formatMinor(value, block.currency);
  const debits = block.lines.reduce((sum, l) => sum + l.debitMinor, 0);
  const credits = block.lines.reduce((sum, l) => sum + l.creditMinor, 0);
  return (
    <FinancesBlockCard
      icon={BookOpen}
      title="QuickBooks entry to post"
      trailing={block.entryDate}
      data-testid="finances-block-journal-preview"
    >
      <p className={styles.lead}>{block.memo}</p>
      <table className={styles.table} data-testid="finances-journal-lines">
        <thead>
          <tr>
            <th scope="col">Account</th>
            <th scope="col" className={styles.num}>
              Debit
            </th>
            <th scope="col" className={styles.num}>
              Credit
            </th>
          </tr>
        </thead>
        <tbody>
          {block.lines.map((line, index) => (
            <tr key={`${line.accountName}-${index}`}>
              <td>
                {line.accountName}
                {line.memo ? <span className={styles.muted}> ({line.memo})</span> : null}
              </td>
              <td className={styles.num}>{line.debitMinor > 0 ? m(line.debitMinor) : ''}</td>
              <td className={styles.num}>{line.creditMinor > 0 ? m(line.creditMinor) : ''}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td className={styles.num}>{m(debits)}</td>
            <td className={styles.num}>{m(credits)}</td>
          </tr>
        </tfoot>
      </table>
      <table
        className={`${styles.table} ${styles.tableGap}`}
        data-testid="finances-journal-balances"
      >
        <thead>
          <tr>
            <th scope="col">Balance</th>
            <th scope="col" className={styles.num}>
              Before
            </th>
            <th scope="col" className={styles.num}>
              After
            </th>
          </tr>
        </thead>
        <tbody>
          {block.balances.map((balance, index) => (
            <tr key={`${balance.accountName}-${index}`}>
              <td>{balance.accountName}</td>
              <td className={styles.num}>{m(balance.beforeMinor)}</td>
              <td className={styles.num}>{m(balance.afterMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ApprovalBar
        label="Approve to post"
        consequence="Posts this entry to QuickBooks exactly as shown."
        revision={block.approvalRevision}
        onApprove={onApprove ? () => onApprove(block) : undefined}
      />
    </FinancesBlockCard>
  );
}
