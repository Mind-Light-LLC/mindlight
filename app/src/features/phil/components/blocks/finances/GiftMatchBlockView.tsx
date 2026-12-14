import React from 'react';
import { Link2 } from 'lucide-react';
import { Figure, FinancesActionButton, FinancesBlockCard } from './FinancesBlockParts';
import { formatMinor, restrictionLabel, type GiftMatchBlock } from './financesBlockTypes';
import styles from './financesBlocks.module.css';

export interface GiftMatchBlockViewProps {
  block: GiftMatchBlock;
  onConfirm?: (block: GiftMatchBlock) => void;
  onChangeFund?: (block: GiftMatchBlock) => void;
  onSplit?: (block: GiftMatchBlock) => void;
}

/**
 * `finances.gift_match`: the gift, the deposit and the fund side by side, with
 * how sure Phil is and why. Confirm accepts the match as shown; Change fund and
 * Split hand the decision back to the host. Nothing is recorded here.
 */
export function GiftMatchBlockView({
  block,
  onConfirm,
  onChangeFund,
  onSplit,
}: GiftMatchBlockViewProps): React.ReactElement {
  const { gift, deposit, fund, currency } = block;
  const confidence = `${Math.round(block.confidence * 100)}% confident`;
  return (
    <FinancesBlockCard
      icon={Link2}
      title="Match this gift to a deposit"
      trailing={confidence}
      data-testid="finances-block-gift-match"
    >
      <div className={styles.sideBySide}>
        <div className={styles.panel} data-testid="finances-gift-panel">
          <Figure label="Gift" value={formatMinor(gift.amountMinor, currency)} />
          <p className={styles.muted}>
            {gift.donorName}, received {gift.receivedOn}
          </p>
        </div>
        <div className={styles.panel} data-testid="finances-deposit-panel">
          <Figure label="Deposit" value={formatMinor(deposit.amountMinor, currency)} />
          <p className={styles.muted}>
            {deposit.account}, deposited {deposit.depositedOn}
          </p>
        </div>
        <div className={styles.panel} data-testid="finances-fund-panel">
          <Figure label="Fund" value={fund.name} />
          <p className={styles.muted}>{restrictionLabel(fund.restriction)}</p>
        </div>
      </div>
      <p className={`${styles.lead} ${styles.reason}`}>{block.reason}</p>
      <div className={styles.actions}>
        <FinancesActionButton
          label="Change fund"
          onClick={onChangeFund ? () => onChangeFund(block) : undefined}
          data-testid="finances-gift-match-change-fund"
        />
        <FinancesActionButton
          label="Split"
          onClick={onSplit ? () => onSplit(block) : undefined}
          data-testid="finances-gift-match-split"
        />
        <FinancesActionButton
          label="Confirm"
          emphasis="primary"
          onClick={onConfirm ? () => onConfirm(block) : undefined}
          data-testid="finances-gift-match-confirm"
        />
      </div>
    </FinancesBlockCard>
  );
}
