import React, { Suspense, lazy } from 'react';
import { typography } from '@styles/tokens';
import { SurfaceState } from '@components/ui/SurfaceState';
import { GlassCard } from '@components/ui/glass';
import { DONORS_ACCENT } from '../donorsAccent';
import type { SegmentDonor } from './SegmentResultsTable';

const SegmentResultsTable = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- the segment results table and outreach bar load on demand, keeping the base donors chunk lean
  import('./SegmentResultsTable').then((m) => ({ default: m.SegmentResultsTable })),
);

export interface SegmentStatsSummary {
  count: number;
  pctOfTotal: number;
  totalGiving: number;
  avgScore: number;
}

interface ResultsPanelProps {
  filteredDonors: SegmentDonor[];
  segmentStats: SegmentStatsSummary;
  /**
   * Fiscal year the LYBUNT/SYBUNT filter was anchored to, e.g. "FY2026".
   * Undefined when no fiscal filter is active. Present on purpose: an org that
   * does not run on a calendar year needs to SEE which year produced this list,
   * because a list anchored to the wrong year looks exactly like a right one.
   */
  fiscalYearLabel?: string;
}

/**
 * Stat values are neutral ink with the segment count in the workspace rose:
 * the old four-hue tile strip (gold/blue/green/amber) was decorative color,
 * which the foundation bans.
 */
const STATS = (segmentStats: SegmentStatsSummary) => [
  { label: 'Donors in Segment', value: segmentStats.count, color: DONORS_ACCENT },
  { label: '% of Total', value: `${segmentStats.pctOfTotal}%` },
  {
    label: 'Total Giving',
    value: `$${segmentStats.totalGiving.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
  },
  { label: 'Avg Affinity', value: segmentStats.avgScore },
];

const ResultsPanel = ({ filteredDonors, segmentStats, fiscalYearLabel }: ResultsPanelProps) => (
  <div
    style={{
      flex: '999 1 420px',
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: '1rem',
    }}
  >
    {fiscalYearLabel && (
      <div
        style={{
          fontSize: typography.xs,
          color: 'var(--ml-color-text-muted, #888)',
          letterSpacing: typography.wide,
        }}
      >
        Fiscal year in progress: {fiscalYearLabel}. Lapsed lists are measured against it, not
        against a rolling 12 months.
      </div>
    )}

    {/* Stats Bar */}
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: '1rem',
      }}
    >
      {STATS(segmentStats).map((stat) => (
        <GlassCard key={stat.label} accent={DONORS_ACCENT} padding="1.25rem" radius="xl">
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                fontSize: typography.xs,
                fontWeight: typography.bold,
                color: 'var(--ml-color-text-muted, #888)',
                textTransform: 'uppercase',
                marginBottom: '0.4rem',
              }}
            >
              {stat.label}
            </div>
            <div
              style={{
                fontSize: typography['3xl'],
                fontWeight: typography.extrabold,
                color: stat.color || 'var(--ml-color-text-primary, #1a1a1a)',
                letterSpacing: '-0.5px',
              }}
            >
              {stat.value}
            </div>
          </div>
        </GlassCard>
      ))}
    </div>

    {/* Donor List: sort, page and header through the one list model. */}
    <Suspense
      fallback={
        <SurfaceState state="loading" shape="rows" lines={3} label="Loading segment results" />
      }
    >
      <SegmentResultsTable
        donors={filteredDonors}
        segmentLabel={fiscalYearLabel ? `Fiscal segment (${fiscalYearLabel})` : undefined}
      />
    </Suspense>
  </div>
);

export default ResultsPanel;
