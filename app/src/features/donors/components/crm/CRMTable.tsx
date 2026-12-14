import React from 'react';
import { colors, typography, radius } from '@styles/tokens';
import { GlassCard, GlassListRow, SkeletonRow } from '@components/ui/glass';
import { DataListHeader, DataListPager, type DataListState } from '@components/ui/dataList';
import { DONORS_ACCENT } from '../../donorsAccent';
import { DonationCreditBadge } from '../../crm-universal';
import { TierIcon } from '../../tierIcon';
import { DONOR_COLUMNS, type DirectoryDonorRow, type DonorSortKey } from './crmColumns';

/**
 * The donor directory as an intelligence list, not a contact grid.
 *
 * Hierarchy per the donors stencil: primary = name + engagement tier (computed
 * affinity, previously hidden); secondary = total given (the value anchor,
 * right-aligned); tertiary = last-gift caption. Email/phone/location live in
 * the profile sheet, not the row. Rows are GlassListRow (visible hover +
 * chevron affordance); every sortable header shows its sort affordance at rest.
 *
 * The list state comes from the parent, because the household mode beside this
 * table shares the same sort and the toggle between them must not reset it.
 */

const TierChip = ({ tierConfig }) => {
  if (!tierConfig?.label) return null;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.25rem',
        padding: '0.1rem 0.45rem',
        borderRadius: radius.pill,
        background: `${tierConfig.color || DONORS_ACCENT}14`,
        color: tierConfig.color || DONORS_ACCENT,
        fontSize: typography.xs,
        fontWeight: typography.bold,
        whiteSpace: 'nowrap',
      }}
    >
      <TierIcon name={tierConfig.icon} size={11} color={tierConfig.color || DONORS_ACCENT} />
      {tierConfig.label}
    </span>
  );
};

function lastGiftCaption(donor: DirectoryDonorRow): string {
  const parts: string[] = [];
  if (donor.lastGift) parts.push(`Last gift ${new Date(donor.lastGift).toLocaleDateString()}`);
  if (donor.giftCount) parts.push(`${donor.giftCount} ${donor.giftCount === 1 ? 'gift' : 'gifts'}`);
  if (donor.orgName) parts.push(donor.orgName);
  return parts.join(' · ');
}

interface CRMTableProps {
  list: DataListState<DirectoryDonorRow, DonorSortKey>;
  searchQuery: string;
  sourceFilter: string;
  setSelectedDonor: (donor: DirectoryDonorRow) => void;
  loading?: boolean;
  error?: string | null;
}

const CRMTable = ({
  list,
  searchQuery,
  sourceFilter,
  setSelectedDonor,
  loading = false,
  error = null,
}: CRMTableProps) => {
  return (
    <GlassCard accent={DONORS_ACCENT} padding="0.6rem" data-testid="donor-directory-list">
      <DataListHeader
        columns={DONOR_COLUMNS}
        sort={list.sort}
        onToggleSort={list.onToggleSort}
        accent={DONORS_ACCENT}
        trailingInset="3rem"
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingTop: '0.35rem' }}>
        {error ? (
          <div
            role="alert"
            style={{
              padding: '1rem',
              color: 'var(--ml-color-danger)',
              fontWeight: typography.semibold,
            }}
          >
            Donors could not be loaded. Try refreshing the directory.
          </div>
        ) : loading ? (
          Array.from({ length: 6 }, (_, i) => (
            <SkeletonRow key={i} aria-label="Loading donors" data-testid="donor-row-skeleton" />
          ))
        ) : list.rows.length > 0 ? (
          list.rows.map((donor) => (
            <GlassListRow
              key={donor.id}
              data-testid="donor-row"
              onClick={() => setSelectedDonor(donor)}
              leading={
                <span
                  aria-hidden
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: radius.base,
                    background: colors.overlay4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: typography.sm,
                    fontWeight: typography.bold,
                    color: 'var(--ml-color-text-secondary, #666)',
                    flexShrink: 0,
                  }}
                >
                  {(donor.name || donor.email || 'A')[0].toUpperCase()}
                </span>
              }
              title={
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontWeight: typography.bold }}>{donor.name || 'Anonymous'}</span>
                  <TierChip tierConfig={donor.affinity?.tierConfig} />
                  {donor.creditType ? (
                    <DonationCreditBadge
                      creditType={donor.creditType}
                      creditReason={donor.creditReason}
                      matchParentDonationId={donor.matchParentDonationId}
                      size="xs"
                    />
                  ) : null}
                </span>
              }
              subtitle={lastGiftCaption(donor) || undefined}
              value={
                <span
                  style={{
                    fontWeight: typography.extrabold,
                    fontSize: typography.md,
                    color: 'var(--ml-color-text-primary, #1a1a1a)',
                  }}
                >
                  $
                  {donor.totalGiven.toLocaleString(undefined, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 0,
                  })}
                </span>
              }
            />
          ))
        ) : (
          <div
            style={{
              padding: '3rem',
              textAlign: 'center',
              color: 'var(--ml-color-text-muted, #999)',
              fontWeight: typography.semibold,
              fontSize: typography.base,
            }}
          >
            {searchQuery || sourceFilter !== 'all'
              ? 'No donors match your filters'
              : 'No donor data yet. Import from your existing CRM or upload a CSV to get started.'}
          </div>
        )}
      </div>

      {list.totalPages > 1 && (
        <DataListPager
          page={list.page}
          totalPages={list.totalPages}
          rangeStart={list.rangeStart}
          rangeEnd={list.rangeEnd}
          total={list.total}
          onPrev={list.onPrev}
          onNext={list.onNext}
          accent={DONORS_ACCENT}
          noun="donors"
        />
      )}
    </GlassCard>
  );
};

export default CRMTable;
