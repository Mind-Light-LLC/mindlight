import React from 'react';
import { Award, GitBranch, HeartHandshake } from 'lucide-react';
import { Badge } from '@components/ui';
import type { DonationCreditReason, DonationCreditType } from '@api/domains/donors/crmUniversalApi';
import { CREDIT_REASON_LABELS, formatCurrencyOrNotRecorded } from './crmUniversalFormat';
import styles from './crmUniversal.module.css';

export interface DonationCreditBadgeProps {
  creditType: DonationCreditType;
  creditReason?: DonationCreditReason | null;
  amount?: number | null;
  currency?: string;
  matchParentDonationId?: string | null;
  showAmount?: boolean;
  size?: 'xs' | 'sm' | 'md';
}

/**
 * Displays hard vs soft credit attribution for a donation, with optional
 * tabular currency formatting and matching-gift parent lineage badge.
 */
export function DonationCreditBadge({
  creditType,
  creditReason,
  amount,
  currency = 'USD',
  matchParentDonationId,
  showAmount = false,
  size = 'sm',
}: DonationCreditBadgeProps): JSX.Element {
  const isHard = creditType === 'hard';
  const primaryLabel = isHard ? 'Hard credit' : 'Soft credit';
  const reasonLabel = creditReason ? CREDIT_REASON_LABELS[creditReason] : null;
  const formattedAmount = showAmount ? formatCurrencyOrNotRecorded(amount, currency) : null;

  return (
    <span className={styles.creditBadgeGroup} data-testid="donation-credit-badge">
      <Badge
        variant={isHard ? 'success' : 'info'}
        size={size}
        icon={isHard ? Award : HeartHandshake}
        aria-label={`${primaryLabel}${reasonLabel ? `, ${reasonLabel}` : ''}`}
      >
        <span>{primaryLabel}</span>
        {reasonLabel && <span>· {reasonLabel}</span>}
        {formattedAmount && <span className={styles.tabular}>· {formattedAmount}</span>}
      </Badge>
      {matchParentDonationId && (
        <Badge
          variant="purple"
          size={size}
          icon={GitBranch}
          aria-label="Matched gift linked to parent donation"
        >
          <span>Matched gift</span>
        </Badge>
      )}
    </span>
  );
}
