import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { PieChart, AlertTriangle } from 'lucide-react';
import FinanceCard from './FinanceCard';
import { assignCategoricalColors } from './overview/programColors';
import ConnectSourceCTA from '@components/ui/ConnectSourceCTA';
import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
import { useProgramBudgets, type ProgramBudgetRow } from '../hooks/useProgramBudgets';

/**
 * Where the money went, by program, as one glance.
 *
 * This replaced a per-program list of editable "Planned" inputs on the Overview.
 * That list was a planning tool sitting on a summary screen: nine rows of empty
 * number boxes reading "Not set", which is a to-do list rather than an answer.
 * The editor still exists and still works, it just moved to Spending, where the
 * spend it plans against already lives.
 *
 * Colours come from `--ml-finance-series-*`, the same ramp the KPI tiles above
 * use, so a program keeps one colour across the whole tab. Surfaces come from
 * the glass kit rather than `@styles/palette`, because the palette values are
 * static hexes: the old card painted `surface.raised` and stayed white in the
 * evening scene while everything around it went dark.
 */

export interface ProgramSpendPieProps {
  nonprofitId: string | undefined | null;
}

/*
 * Colour comes from `assignCategoricalColors`, not from a ramp indexed by rank.
 *
 * This used to be `--ml-finance-series-1..6` picked by sorted position, which
 * broke two rules at once. That token set is a SEQUENTIAL ramp (one green,
 * light to dark): measured with the palette validator on 2026-08-25, using it
 * for identity fails every check, worst adjacent pair ΔE 5.5 against a
 * normal-vision floor of 15, so nobody could tell one program from the next.
 * And indexing by rank meant a program changed colour whenever another program
 * out-spent it. See ./overview/programColors.ts.
 */

/** Beyond this, slices are too thin to read, so the tail is grouped. */
const MAX_SLICES = 5;

const RADIUS = 62;
const STROKE = 26;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const money = (n: number): string =>
  `$${Math.round(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

export type Slice = { id: string; label: string; value: number; color: string };

/**
 * Actual spend per program, largest first, tail grouped into "Other programs".
 *
 * Exported for test: the grouping is the part worth pinning, because a nine
 * program org is the normal case and an ungrouped nine slice pie is unreadable.
 */
export function buildSlices(rows: ProgramBudgetRow[]): Slice[] {
  const spending = rows.filter((r) => r.actual > 0).sort((a, b) => b.actual - a.actual);
  if (spending.length === 0) return [];

  const head = spending.slice(0, MAX_SLICES);
  const tail = spending.slice(MAX_SLICES);
  // Assigned from stable program ids, so re-sorting never repaints a program.
  const palette = assignCategoricalColors([...head.map((r) => r.programId), '__other']);
  const slices: Slice[] = head.map((r) => ({
    id: r.programId,
    label: r.programName,
    value: r.actual,
    color: palette[r.programId],
  }));

  if (tail.length > 0) {
    slices.push({
      id: '__other',
      label: `${tail.length} more program${tail.length === 1 ? '' : 's'}`,
      value: tail.reduce((sum, r) => sum + r.actual, 0),
      color: palette.__other,
    });
  }
  return slices;
}

const Donut = ({ slices, total }: { slices: Slice[]; total: number }) => {
  let offset = 0;
  return (
    <svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="Spend by program">
      <g transform="rotate(-90 80 80)">
        {slices.map((s, i) => {
          const fraction = s.value / total;
          const dash = fraction * CIRCUMFERENCE;
          const thisOffset = offset;
          offset += fraction;
          return (
            <motion.circle
              key={s.id}
              cx="80"
              cy="80"
              r={RADIUS}
              fill="none"
              stroke={s.color}
              strokeWidth={STROKE}
              strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
              strokeDashoffset={-thisOffset * CIRCUMFERENCE}
              initial={{ opacity: 0, strokeDasharray: `0 ${CIRCUMFERENCE}` }}
              animate={{ opacity: 1, strokeDasharray: `${dash} ${CIRCUMFERENCE - dash}` }}
              transition={{ duration: 0.6, delay: i * 0.09, ease: 'easeOut' }}
            />
          );
        })}
      </g>
      <text
        x="80"
        y="76"
        textAnchor="middle"
        style={{ fontSize: '1.05rem', fontWeight: 800, fill: 'var(--ml-color-text-primary)' }}
      >
        {money(total)}
      </text>
      <text
        x="80"
        y="94"
        textAnchor="middle"
        style={{ fontSize: '0.62rem', fill: 'var(--ml-color-text-muted)' }}
      >
        coded to programs
      </text>
    </svg>
  );
};

/**
 * Nothing to chart is a real answer, and it is the one most orgs see first.
 *
 * A pie drawn from zeros would have to invent equal slices, which reads as
 * "your spend is evenly split" when the truth is "no spend has been coded yet".
 * So the empty state draws an outline and says which of those two it is.
 */
const EmptyRing = ({ programCount }: { programCount: number }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap' }}>
    {/*
      R2 density: the 160x160 dashed placeholder ring was deleted. It reserved a
      chart's worth of height to draw the absence of a chart, which is the exact
      shrink-instead-of-delete move R2 exists to stop. The sentence beside it
      already said everything the ring did, and said it in words.
    */}
    <p style={{ margin: 0, color: 'var(--ml-color-text-muted)', fontSize: '0.85rem', flex: 1 }}>
      {programCount > 0 ? (
        <ConnectSourceCTA
          reason={`No spend is coded to a program yet, across ${programCount} program${programCount === 1 ? '' : 's'}. Phil codes each transaction to the program it belongs to once a source is connected.`}
          label="Connect a bank or your books"
          accent={FINANCIAL_TAB_ACCENT}
        />
      ) : (
        'No programs yet. Add one in the Programs workspace and its spend will appear here.'
      )}
    </p>
  </div>
);

const ProgramSpendPie = ({ nonprofitId }: ProgramSpendPieProps) => {
  const { rows, loading, error } = useProgramBudgets(nonprofitId);
  const slices = useMemo(() => buildSlices(rows), [rows]);
  const total = useMemo(() => slices.reduce((sum, s) => sum + s.value, 0), [slices]);

  return (
    <FinanceCard icon={PieChart} title="Program spend" data-testid="program-spend-card">
      {loading ? (
        <p style={{ color: 'var(--ml-color-text-muted)', fontSize: '0.85rem' }}>
          Loading program spend...
        </p>
      ) : null}

      {/* A failed read must never render as "nothing spent". */}
      {!loading && error ? (
        <div
          role="alert"
          style={{
            display: 'flex',
            gap: '0.5rem',
            alignItems: 'flex-start',
            color: 'var(--ml-color-text-muted)',
            fontSize: '0.85rem',
          }}
        >
          <AlertTriangle size={15} color="var(--ml-color-danger)" aria-hidden />
          <span>
            Program spend could not be loaded. This is a read failure, not an empty chart.
          </span>
        </div>
      ) : null}

      {!loading && !error && slices.length === 0 ? <EmptyRing programCount={rows.length} /> : null}

      {!loading && !error && slices.length > 0 ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.75rem', flexWrap: 'wrap' }}>
          <Donut slices={slices} total={total} />
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
              flex: 1,
              minWidth: '190px',
            }}
          >
            {slices.map((s) => (
              <li
                key={s.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  fontSize: '0.85rem',
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    background: s.color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ color: 'var(--ml-color-text-primary)', flex: 1 }}>{s.label}</span>
                <span style={{ color: 'var(--ml-color-text-muted)' }}>
                  {money(s.value)} · {Math.round((s.value / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </FinanceCard>
  );
};

export default ProgramSpendPie;
