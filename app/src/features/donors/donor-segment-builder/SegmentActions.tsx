import React from 'react';
import { Trash2 } from 'lucide-react';
import { GlassCard } from '@components/ui/glass';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import {
  countStoredSegment,
  describeStoredSegment,
  normalizeStoredFilters,
  type SegmentMatchDonor,
} from '../donor-segment-chips/segmentMatch';
import { DEFAULT_FILTERS, PRESETS } from './constants';
import type { SavedSegment } from './types';

interface SegmentActionsProps {
  scoredDonors: SegmentMatchDonor[];
  fiscalYearStartMonth: number;
  setFilters: (filters: Record<string, unknown>) => void;
  savedSegments: SavedSegment[];
  onDeleteSegment: (id: string) => void;
}

const SegmentActions = ({
  scoredDonors,
  fiscalYearStartMonth,
  setFilters,
  savedSegments,
  onDeleteSegment,
}: SegmentActionsProps) => {
  const ctx = { fiscalYearStartMonth };
  const items = [
    ...savedSegments.map((s) => ({
      id: s.id,
      name: s.name,
      desc: describeStoredSegment(s.filters),
      filters: normalizeStoredFilters(s.filters) as unknown as Record<string, unknown>,
      raw: s.filters,
      saved: true,
    })),
    ...PRESETS.map((p) => ({
      id: `p-${p.id}`,
      name: p.name,
      desc: p.description,
      filters: { ...DEFAULT_FILTERS, ...p.filters },
      raw: p.filters,
      saved: false,
    })),
  ];

  return (
    <GlassCard accent={DONORS_ACCENT} padding="1.25rem" style={{ flex: '1 1 320px' }}>
      <section
        aria-label="Segments"
        style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.72rem',
            color: T.muted,
          }}
        >
          <strong style={{ color: DONORS_ACCENT, letterSpacing: '0.1em' }}>
            SEGMENTS · {items.length} LIVE
          </strong>
          <span>Phil keeps the counts current</span>
        </div>
        {items.map((row) => {
          const stats = countStoredSegment(scoredDonors, row.raw, ctx);
          return (
            <div
              key={row.id}
              role="button"
              tabIndex={0}
              onClick={() => setFilters(row.filters)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setFilters(row.filters)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.7rem',
                padding: '0.55rem 0.7rem',
                borderRadius: '12px',
                background: T.inkWash,
                cursor: 'pointer',
              }}
            >
              <strong
                style={{ width: '2.2rem', textAlign: 'center', fontSize: '1.1rem', color: T.ink }}
              >
                {stats.count}
              </strong>
              <span style={{ flex: 1, minWidth: 0, fontSize: '0.75rem', color: T.muted }}>
                <strong style={{ display: 'block', fontSize: '0.85rem', color: T.ink }}>
                  {row.name}
                </strong>
                {row.desc} · ${Math.round(stats.totalGiving).toLocaleString()} lifetime
              </span>
              {row.saved && (
                <button
                  type="button"
                  aria-label={`Delete ${row.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSegment(row.id);
                  }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.faint }}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          );
        })}
      </section>
    </GlassCard>
  );
};

export default SegmentActions;
