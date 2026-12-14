import React from 'react';
import { Mail } from 'lucide-react';
import {
  ApprovalBar,
  CitedClause,
  FinancesActionButton,
  FinancesBlockCard,
} from './FinancesBlockParts';
import {
  formatMinor,
  type AcknowledgmentBatchBlock,
  type AcknowledgmentLetter,
} from './financesBlockTypes';
import styles from './financesBlocks.module.css';

export interface AcknowledgmentBatchBlockViewProps {
  block: AcknowledgmentBatchBlock;
  onPreviewLetter?: (letter: AcknowledgmentLetter, block: AcknowledgmentBatchBlock) => void;
  onApprove?: (block: AcknowledgmentBatchBlock) => void;
}

/**
 * `finances.acknowledgment_batch`: gifts of $250 or more that need a written
 * acknowledgment, each with the clause that requires it and, where the donor
 * received goods or services, the quid pro quo disclosure. Each letter can be
 * previewed; sending always needs a person.
 */
export function AcknowledgmentBatchBlockView({
  block,
  onPreviewLetter,
  onApprove,
}: AcknowledgmentBatchBlockViewProps): React.ReactElement {
  const m = (value: number) => formatMinor(value, block.currency);
  const count = block.letters.length;
  const noun = count === 1 ? 'letter' : 'letters';
  return (
    <FinancesBlockCard
      icon={Mail}
      title="Acknowledgment letters to send"
      trailing={`${count} ${noun}`}
      data-testid="finances-block-acknowledgment-batch"
    >
      <p className={styles.muted}>Gifts of $250 or more need a written acknowledgment.</p>
      <ul className={styles.letters}>
        {block.letters.map((letter) => (
          <li key={letter.giftId} className={styles.letter} data-testid="finances-ack-letter">
            <div className={styles.letterBody}>
              <p className={styles.letterHead}>
                <b>{letter.donorName}</b>, {m(letter.amountMinor)} received {letter.receivedOn}
              </p>
              {letter.quidProQuo ? (
                <p className={styles.muted} data-testid="finances-ack-qpq">
                  Quid pro quo disclosure: received {letter.quidProQuo.goodsDescription} worth{' '}
                  {m(letter.quidProQuo.fairMarketValueMinor)}, so{' '}
                  {m(letter.quidProQuo.deductibleMinor)} is deductible.
                </p>
              ) : null}
              <CitedClause term={letter.jurisdictionClause} />
            </div>
            <FinancesActionButton
              label="Preview"
              onClick={onPreviewLetter ? () => onPreviewLetter(letter, block) : undefined}
              data-testid={`finances-ack-preview-${letter.giftId}`}
            />
          </li>
        ))}
      </ul>
      <ApprovalBar
        label={`Approve to send ${count} ${noun}`}
        consequence={`Sends ${count} acknowledgment ${noun} to donors.`}
        revision={block.approvalRevision}
        onApprove={onApprove ? () => onApprove(block) : undefined}
      />
    </FinancesBlockCard>
  );
}
