import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { PhoneCall } from 'lucide-react';
import { typography, radius } from '@styles/tokens';
import { GlassCard } from '@components/ui/glass';
import {
  DataListHeader,
  DataListPager,
  useDataList,
  type DataListColumn,
} from '@components/ui/dataList';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { openLiveDraftInSidePortal } from '../donor-reports/reportSidePortalBridge';
import { TierIcon } from '../tierIcon';
import { SegmentOutreachBar, buildSegmentDonorBrief } from './SegmentOutreachBar';

/** What the segment builder scores a donor into; the fields this table reads. */
export interface SegmentDonor {
  id: string;
  name?: string | null;
  email?: string | null;
  totalGiven: number;
  giftCount: number;
  lastGift?: string | null;
  sources?: string[];
  affinity?: {
    score?: number;
    tierConfig?: { color?: string; icon?: string };
    riskConfig?: { color?: string; label?: string };
  };
}

const PAGE_SIZE = 50;

type SegmentSortKey =
  'donor' | 'affinity' | 'total' | 'gifts' | 'last' | 'risk' | 'sources' | 'action';

/** Risk, Sources, and Action are non-sorted columns. */
const COLUMNS: DataListColumn<SegmentDonor, SegmentSortKey>[] = [
  { key: 'donor', label: 'Donor', sortValue: (d) => d.name || d.email || null },
  {
    key: 'affinity',
    label: 'Affinity',
    sortValue: (d) => d.affinity?.score ?? 0,
    defaultDir: 'desc',
  },
  { key: 'total', label: 'Total Given', sortValue: (d) => d.totalGiven, defaultDir: 'desc' },
  { key: 'gifts', label: 'Gifts', sortValue: (d) => d.giftCount, defaultDir: 'desc' },
  {
    key: 'last',
    label: 'Last Gift',
    sortValue: (d) => (d.lastGift ? new Date(d.lastGift) : null),
    defaultDir: 'desc',
  },
  { key: 'risk', label: 'Risk' },
  { key: 'sources', label: 'Sources' },
  { key: 'action', label: 'Action' },
];

const COLUMN_WIDTHS: Record<SegmentSortKey, string> = {
  donor: '24%',
  affinity: '11%',
  total: '13%',
  gifts: '8%',
  last: '13%',
  risk: '10%',
  sources: '11%',
  action: '10%',
};
const HEADER_WIDTHS = Object.fromEntries(
  Object.entries(COLUMN_WIDTHS).map(([key, width]) => [key, `0 0 ${width}`]),
) as Record<SegmentSortKey, string>;

const tdBorder = `1px solid ${T.borderSubtle}`;

interface SegmentResultsTableProps {
  donors: SegmentDonor[];
  segmentLabel?: string;
  onClosePopup?: () => void;
}

export function SegmentResultsTable({
  donors,
  segmentLabel,
  onClosePopup,
}: SegmentResultsTableProps): JSX.Element {
  const list = useDataList({ rows: donors, columns: COLUMNS, pageSize: PAGE_SIZE });
  const totalGiving = useMemo(
    () => donors.reduce((sum, donor) => sum + (donor.totalGiven || 0), 0),
    [donors],
  );
  const resolvedLabel = (segmentLabel || '').trim() || 'Matched donor segment';

  return (
    <GlassCard accent={DONORS_ACCENT} padding="0" style={{ overflow: 'hidden', flex: 1 }}>
      {donors.length > 0 && (
        <SegmentOutreachBar
          donors={donors}
          totalGiving={totalGiving}
          segmentLabel={resolvedLabel}
          onClosePopup={onClosePopup}
        />
      )}

      <DataListHeader
        columns={COLUMNS}
        sort={list.sort}
        onToggleSort={list.onToggleSort}
        accent={DONORS_ACCENT}
        widths={HEADER_WIDTHS}
        style={{
          gap: 0,
          padding: '0.75rem 1rem',
          background: T.card,
          borderBottom: `2px solid ${T.borderStrong}`,
        }}
      />
      <div style={{ overflowX: 'auto', maxHeight: '55vh', overflowY: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup>
            {COLUMNS.map((c) => (
              <col key={c.key} style={{ width: COLUMN_WIDTHS[c.key] }} />
            ))}
          </colgroup>
          <tbody>
            {list.rows.map((donor, idx) => (
              <motion.tr
                key={donor.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: idx * 0.01 }}
              >
                <td
                  style={{
                    padding: '0.7rem 1rem',
                    fontSize: typography.base,
                    fontWeight: typography.bold,
                    color: T.ink,
                    borderBottom: tdBorder,
                  }}
                >
                  <div>{donor.name || donor.email || 'Anonymous'}</div>
                  {donor.email && (
                    <div
                      style={{
                        fontSize: typography.sm,
                        color: T.faint,
                        fontWeight: typography.medium,
                      }}
                    >
                      {donor.email}
                    </div>
                  )}
                </td>
                <td style={{ padding: '0.7rem 1rem', borderBottom: tdBorder }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.2rem 0.5rem',
                      borderRadius: radius.sm,
                      background: `color-mix(in srgb, ${donor.affinity?.tierConfig?.color || T.faint} 6%, transparent)`,
                      color: donor.affinity?.tierConfig?.color || T.faint,
                      fontSize: typography.sm,
                      fontWeight: typography.extrabold,
                    }}
                  >
                    <TierIcon
                      name={donor.affinity?.tierConfig?.icon}
                      size={13}
                      color={donor.affinity?.tierConfig?.color || T.faint}
                    />{' '}
                    {donor.affinity?.score || 0}
                  </span>
                </td>
                <td
                  style={{
                    padding: '0.7rem 1rem',
                    fontWeight: typography.extrabold,
                    color: T.ink,
                    borderBottom: tdBorder,
                  }}
                >
                  ${donor.totalGiven.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </td>
                <td
                  style={{
                    padding: '0.7rem 1rem',
                    color: T.muted,
                    borderBottom: tdBorder,
                    textAlign: 'center',
                  }}
                >
                  {donor.giftCount}
                </td>
                <td
                  style={{
                    padding: '0.7rem 1rem',
                    color: T.muted,
                    fontSize: typography.base,
                    borderBottom: tdBorder,
                  }}
                >
                  {donor.lastGift ? new Date(donor.lastGift).toLocaleDateString() : 'None'}
                </td>
                <td style={{ padding: '0.7rem 1rem', borderBottom: tdBorder }}>
                  <span
                    style={{
                      fontSize: typography.xs,
                      fontWeight: typography.extrabold,
                      color: donor.affinity?.riskConfig?.color || T.faint,
                      background: `color-mix(in srgb, ${donor.affinity?.riskConfig?.color || T.faint} 6%, transparent)`,
                      padding: '0.15rem 0.4rem',
                      borderRadius: radius.xs,
                      textTransform: 'uppercase',
                    }}
                  >
                    {donor.affinity?.riskConfig?.label || 'None'}
                  </span>
                </td>
                <td
                  style={{
                    padding: '0.7rem 1rem',
                    borderBottom: tdBorder,
                    fontSize: typography.sm,
                    color: T.faint,
                  }}
                >
                  {(donor.sources || []).join(', ')}
                </td>
                <td style={{ padding: '0.7rem 1rem', borderBottom: tdBorder }}>
                  <button
                    type="button"
                    data-testid="segment-row-brief-btn"
                    aria-label={`Brief on ${donor.name || donor.email || 'Anonymous'}`}
                    onClick={() =>
                      openLiveDraftInSidePortal(
                        buildSegmentDonorBrief(donor, resolvedLabel),
                        onClosePopup,
                      )
                    }
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      padding: '0.25rem 0.55rem',
                      borderRadius: '999px',
                      border: `1px solid ${T.borderSubtle}`,
                      background: T.bgSurface,
                      color: T.ink,
                      fontSize: typography.xs,
                      fontWeight: typography.bold,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <PhoneCall size={11} /> Brief
                  </button>
                </td>
              </motion.tr>
            ))}
            {donors.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  style={{
                    padding: '3rem',
                    textAlign: 'center',
                    color: T.muted,
                    fontWeight: typography.semibold,
                  }}
                >
                  No donors match this segment criteria
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
}
