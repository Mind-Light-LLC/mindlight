import React from 'react';
import { Layers } from 'lucide-react';
import type { FinancialCompositionRollup } from '../../utils/aggregateFinancialComposition';
import type { ProgramCostTx } from '@lib/programCostSnapshot';
import { buildProgramMoneyRows, fmtUsdCompact, type ProgramMoneyRow } from './programMoneyModel';

/**
 * By program: where money comes in, ranked, with what each program spent beside it.
 *
 * Simplified 2026-07-30. It used to draw TWO stacked bars per row, money in and
 * spend, in two arbitrary colours (#15803D and a #22c55e "ink"), which needed a
 * legend to decode and made every row two things to read instead of one. Six rows
 * meant twelve bars and a key.
 *
 * Now there is ONE bar per row: the program's share of money in, shaded by rank
 * from the finance ramp, so the ordering is legible without a legend at all.
 * Spend has not been dropped, it is the second figure on the right. A number is
 * the honest way to show a value nobody compares by eye anyway.
 *
 * What deliberately stays: the Unallocated row. Untagged money must remain
 * visible and routable to the attribution inbox rather than being absorbed into a
 * total, which is the whole reason this view is trusted.
 */

export interface ProgramMoneyBreakdownProps {
  rollup?: FinancialCompositionRollup;
  transactions?: readonly ProgramCostTx[];
  /** Routes to Operations, Spending (the attribution inbox). */
  onReviewUnallocated?: () => void;
}

/** Rank is the encoding: step 1 is the largest. Falls back past the ramp's end. */
const shadeFor = (rank: number) => `var(--ml-finance-series-${Math.min(rank + 1, 6)})`;

const Row = ({
  row,
  maxUsd,
  shade,
  muted = false,
  note,
}: {
  row: ProgramMoneyRow;
  maxUsd: number;
  shade: string;
  muted?: boolean;
  note?: string;
}) => (
  <div
    title={`${row.label}: in ${fmtUsdCompact(row.moneyInUsd)}, spend ${fmtUsdCompact(row.spendUsd)}`}
    style={{
      display: 'grid',
      gridTemplateColumns: 'minmax(110px, 160px) 1fr auto',
      gap: '0.8rem',
      alignItems: 'center',
    }}
  >
    <span
      style={{
        fontSize: '0.76rem',
        fontWeight: 700,
        color: muted
          ? 'var(--ml-color-text-muted, #94a3b8)'
          : 'var(--ml-color-text-primary, #0f172a)',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {row.label}
      {note ? <span style={{ fontWeight: 600, opacity: 0.75 }}> &middot; {note}</span> : null}
    </span>

    <span
      style={{
        display: 'block',
        height: 10,
        width: `${Math.max((row.moneyInUsd / maxUsd) * 100, 1.5)}%`,
        minWidth: 3,
        borderRadius: '0 5px 5px 0',
        background: shade,
        opacity: muted ? 0.5 : 1,
      }}
    />

    <span
      style={{
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
        minWidth: 96,
        fontSize: '0.78rem',
        fontWeight: 700,
        color: 'var(--ml-color-text-primary, #0f172a)',
      }}
    >
      {fmtUsdCompact(row.moneyInUsd)}
      <span
        style={{
          marginLeft: '0.5rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-muted, #94a3b8)',
        }}
      >
        &minus;{fmtUsdCompact(row.spendUsd)}
      </span>
    </span>
  </div>
);

const ProgramMoneyBreakdown = ({
  rollup,
  transactions,
  onReviewUnallocated,
}: ProgramMoneyBreakdownProps) => {
  const { rows, unallocated, maxUsd } = React.useMemo(
    () => buildProgramMoneyRows(rollup, transactions),
    [rollup, transactions],
  );

  const hasUnallocated = unallocated.moneyInUsd > 0 || unallocated.spendUsd > 0;
  const hasAnything = rows.length > 0 || hasUnallocated;

  return (
    <section
      aria-label="Finances by program"
      style={{
        padding: '1rem 1.1rem',
        borderRadius: 20,
        border: '1px solid var(--ml-glass-surface-border, rgba(15, 23, 42, 0.08))',
        background: 'var(--ml-glass-surface-bg, rgba(255, 255, 255, 0.66))',
        boxShadow: 'var(--ml-glass-surface-shadow, 0 6px 28px rgba(15, 23, 42, 0.05))',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        height: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
        <Layers size={17} style={{ color: shadeFor(0) }} aria-hidden />
        <span
          style={{
            fontSize: '0.82rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, #0f172a)',
          }}
        >
          By program
        </span>
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: 600,
            color: 'var(--ml-color-text-muted, #94a3b8)',
          }}
        >
          money in, ranked, with spend beside it
        </span>
      </div>

      {!hasAnything ? (
        <p
          style={{
            margin: 0,
            fontSize: '0.76rem',
            color: 'var(--ml-color-text-muted, #94a3b8)',
            lineHeight: 1.45,
          }}
        >
          No attributed money yet. Tag donations and expenses with a program to see where money
          lives by program.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', flex: 1 }}>
          {rows.map((row, i) => (
            <Row key={row.key} row={row} maxUsd={maxUsd} shade={shadeFor(i)} />
          ))}
          {hasUnallocated ? (
            <Row
              row={unallocated}
              maxUsd={maxUsd}
              shade={shadeFor(rows.length)}
              muted
              note="needs tags"
            />
          ) : null}
        </div>
      )}

      {onReviewUnallocated && hasUnallocated ? (
        <button
          type="button"
          onClick={onReviewUnallocated}
          className="btn-reset"
          style={{
            alignSelf: 'flex-start',
            fontSize: '0.7rem',
            fontWeight: 700,
            color: shadeFor(1),
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            textDecoration: 'underline',
            textUnderlineOffset: '3px',
          }}
        >
          Review untagged in the inbox
        </button>
      ) : null}
    </section>
  );
};

export default ProgramMoneyBreakdown;
