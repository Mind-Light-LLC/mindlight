import React from 'react';
import { radius, typography } from '@styles/tokens';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { memberSummaryLine, recordedAmount } from './householdCopy';
import type { HouseholdDonor } from './householdModel';

/**
 * The row for a donor who belongs to no household. Split out of
 * HouseholdGroupedList to keep that file inside the modularity target; nothing
 * here holds state or reads data. The grouped list's own SortHeader lived here
 * too until D1.4b, when the kit's DataListHeader replaced it.
 *
 * The ungrouped donor row deliberately mirrors HouseholdRow's geometry (30px
 * plate, bold name, one muted line, right-aligned amount) so a mixed list reads
 * as one list rather than two kinds of thing stacked together.
 */

export interface DonorEntryRowProps {
  donor: HouseholdDonor;
  onSelect: () => void;
}

export function DonorEntryRow({ donor, onSelect }: DonorEntryRowProps): JSX.Element {
  const label = donor.name || donor.email || 'Anonymous';
  // Null for a donor with no recorded gift. Most of the directory is crm_contacts
  // rows whose total_given is NULL on every prod row, so "$0" here would be a
  // number read off a column that has never been populated.
  const amount = recordedAmount(donor.totalGiven, donor.giftCount);
  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid="ungrouped-donor-row"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.7rem',
        width: '100%',
        padding: '0.7rem 0.9rem',
        background: T.card,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: radius.lg,
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: 'inherit',
      }}
    >
      <span
        aria-hidden
        style={{
          width: '30px',
          height: '30px',
          flexShrink: 0,
          borderRadius: radius.base,
          background: T.inkWash,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: typography.sm,
          fontWeight: typography.bold,
          color: T.muted,
        }}
      >
        {label[0].toUpperCase()}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            fontSize: '0.88rem',
            fontWeight: typography.bold,
            color: T.ink,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </span>
        <span style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: T.muted }}>
          {memberSummaryLine(donor)}
        </span>
      </span>
      <span
        style={
          amount
            ? {
                flexShrink: 0,
                fontSize: typography.md,
                fontWeight: typography.extrabold,
                color: T.ink,
              }
            : { flexShrink: 0, fontSize: '0.72rem', fontWeight: 600, color: T.faint }
        }
      >
        {amount ?? 'None recorded'}
      </span>
    </button>
  );
}
