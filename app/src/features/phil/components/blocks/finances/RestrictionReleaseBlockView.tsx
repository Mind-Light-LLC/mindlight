import React from 'react';
import { Unlock } from 'lucide-react';
import { ApprovalBar, CitedClause, Figure, FinancesBlockCard } from './FinancesBlockParts';
import { formatMinor, restrictionLabel, type RestrictionReleaseBlock } from './financesBlockTypes';
import styles from './financesBlocks.module.css';

export interface RestrictionReleaseBlockViewProps {
  block: RestrictionReleaseBlock;
  onApprove?: (block: RestrictionReleaseBlock) => void;
}

/**
 * `finances.restriction_release`: the restricted amount, what would be
 * released and for what, and the grant or donor term that allows it, quoted.
 * Releasing restricted funds always needs a person, so the approval band is
 * always drawn.
 */
export function RestrictionReleaseBlockView({
  block,
  onApprove,
}: RestrictionReleaseBlockViewProps): React.ReactElement {
  const { currency, fund } = block;
  const remaining = block.restrictedMinor - block.releaseMinor;
  return (
    <FinancesBlockCard
      icon={Unlock}
      title="Release restricted funds"
      trailing={restrictionLabel(fund.restriction)}
      data-testid="finances-block-restriction-release"
    >
      <div className={styles.figures}>
        <Figure
          label={`Restricted in ${fund.name}`}
          value={formatMinor(block.restrictedMinor, currency)}
        />
        <Figure label="To release" value={formatMinor(block.releaseMinor, currency)} />
        <Figure label="Stays restricted" value={formatMinor(remaining, currency)} />
      </div>
      <p className={styles.lead}>For: {block.purpose}</p>
      <p className={styles.muted}>The term that allows this release:</p>
      <CitedClause term={block.term} />
      <ApprovalBar
        label="Approve release"
        consequence={`Moves ${formatMinor(block.releaseMinor, currency)} out of restriction.`}
        revision={block.approvalRevision}
        onApprove={onApprove ? () => onApprove(block) : undefined}
      />
    </FinancesBlockCard>
  );
}
