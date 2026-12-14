import React, { useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import type { FinancialCompositionRollup } from '../utils/aggregateFinancialComposition';
import { colors } from '@styles/tokens';
import { FINANCIAL_NEUTRAL_SURFACE, FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';

export type CompositionDimension = 'program' | 'campaign' | 'restriction';

type Props = {
  rollup: FinancialCompositionRollup;
};

const fmtUsd = (n: number) =>
  n >= 1000000
    ? `$${(n / 1000000).toFixed(1)}M`
    : n >= 1000
      ? `$${(n / 1000).toFixed(1)}K`
      : `$${Math.round(n).toLocaleString()}`;

const DIMS: { id: CompositionDimension; label: string }[] = [
  { id: 'program', label: 'Program' },
  { id: 'campaign', label: 'Campaign' },
  { id: 'restriction', label: 'Restriction' },
];

export const RevenueDimensionBreakdown: React.FC<Props> = ({ rollup }) => {
  const [dimension, setDimension] = useState<CompositionDimension>('program');

  const rows =
    dimension === 'program'
      ? rollup.byProgram.slice(0, 12)
      : dimension === 'campaign'
        ? rollup.byCampaign.slice(0, 12)
        : [
            {
              key: 'unrestricted',
              label: 'Unrestricted',
              amount: rollup.donationRestriction.unrestricted,
            },
            {
              key: 'temporary',
              label: 'Temporarily restricted',
              amount: rollup.donationRestriction.temporarilyRestricted,
            },
            {
              key: 'permanent',
              label: 'Permanently restricted',
              amount: rollup.donationRestriction.permanentlyRestricted,
            },
            {
              key: 'unknown',
              label: 'Unclassified',
              amount: rollup.donationRestriction.unknown,
            },
          ];

  const total = rows.reduce((s, r) => s + r.amount, 0);

  return (
    <div
      style={{
        marginBottom: '1rem',
        padding: '1rem 1.1rem',
        borderRadius: '20px',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        boxShadow: '0 6px 28px rgba(15, 23, 42, 0.05)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <LayoutGrid size={17} color={FINANCIAL_TAB_ACCENT} aria-hidden />
          <span
            style={{
              fontSize: '0.82rem',
              fontWeight: 800,
              color: 'var(--ml-color-text-primary, #0f172a)',
            }}
          >
            Donation rollups by dimension
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
          {DIMS.map((d) => {
            const active = dimension === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setDimension(d.id)}
                className="btn-reset"
                style={{
                  padding: '0.35rem 0.7rem',
                  borderRadius: '999px',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  border: active
                    ? `1px solid ${FINANCIAL_TAB_ACCENT}`
                    : '1px solid rgba(15,23,42,0.08)',
                  background: active ? colors.successTint12 : FINANCIAL_NEUTRAL_SURFACE.background,
                  color: active ? FINANCIAL_TAB_ACCENT : colors.textSecondary,
                }}
              >
                {d.label}
              </button>
            );
          })}
        </div>
      </div>

      {total <= 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: '0.76rem',
            color: 'var(--ml-color-text-muted, #94a3b8)',
            lineHeight: 1.45,
          }}
        >
          No attributed donations yet for this view — tag campaigns, programs, or funds to populate
          breakdowns.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {rows.map((row) => {
            const pct = total > 0 ? Math.round((row.amount / total) * 1000) / 10 : 0;
            return (
              <div
                key={row.key}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.4rem 0',
                  borderBottom: '1px solid rgba(15, 23, 42, 0.06)',
                  fontSize: '0.74rem',
                }}
              >
                <span
                  style={{
                    fontWeight: 650,
                    color: 'var(--ml-color-text-primary)',
                    maxWidth: '62%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {row.label}
                </span>
                <span style={{ fontWeight: 800, color: 'var(--ml-color-text-primary, #0f172a)' }}>
                  {fmtUsd(row.amount)}
                </span>
                <span
                  style={{
                    width: '44px',
                    textAlign: 'right',
                    color: 'var(--ml-color-text-muted, #94a3b8)',
                    fontWeight: 700,
                  }}
                >
                  {pct}%
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
