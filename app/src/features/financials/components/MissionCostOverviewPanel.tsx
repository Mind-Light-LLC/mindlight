import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { Activity, Layers, AlertTriangle } from 'lucide-react';
import ConnectSourceCTA from '@components/ui/ConnectSourceCTA';
import { computeProgramCostSnapshot, type ProgramCostTx } from '@lib/programCostSnapshot';

import { FINANCIAL_ACCENT_SURFACE, FINANCIAL_NEUTRAL_SURFACE } from '../theme/financialGlassTheme';
interface MissionCostOverviewPanelProps {
  transactions?: ProgramCostTx[];
}

function fmtUsd(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0';
  if (n >= 1000000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `$${Math.round(n / 1000)}k`;
  return `$${Math.round(n)}`;
}

/** Financial overview block: synced expense dollars tagged vs unallocated (program_area). */
const MissionCostOverviewPanel: React.FC<MissionCostOverviewPanelProps> = ({ transactions }) => {
  const snap = useMemo(() => computeProgramCostSnapshot(transactions ?? [], 90), [transactions]);

  if (!snap || (snap.totalExpenseUsd <= 0 && snap.expenseTransactionCount === 0)) {
    return (
      <div className="card p-6" style={{ borderStyle: 'dashed', opacity: 0.85 }}>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.5rem' }}
        >
          <Layers size={20} color="#22c55e" aria-hidden />
          <h4 className="text-md font-bold text-primary m-0">Mission vs overhead snapshot</h4>
        </div>
        <p className="text-sm text-secondary m-0" style={{ lineHeight: 1.55 }}>
          <ConnectSourceCTA
            reason="Once transactions sync, classify expenses with a program on intake and Phil surfaces how much recent spend lacks program tags (unallocated), so decisions are grounded in tagging rather than guesswork."
            label="Connect Plaid or QuickBooks"
            accent="#22c55e"
          />
        </p>
      </div>
    );
  }

  const missionShare =
    snap.totalExpenseUsd > 0
      ? Math.round((snap.programDirectUsd / snap.totalExpenseUsd) * 1000) / 10
      : 0;
  const warnUntagged = snap.unallocatedPctOfExpense >= 40;

  const topBuckets = snap.byProgramBucket.slice(0, 5);

  return (
    <div className="card p-6">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Layers size={20} color="#22c55e" aria-hidden />
            <h4 className="text-md font-bold text-primary m-0">Mission-linked vs overhead (90d)</h4>
          </div>
          <p className="text-sm text-secondary m-0 mt-2" style={{ maxWidth: 520 }}>
            Based on synced expense rows: dollars tagged with{' '}
            <code style={{ fontSize: '0.75rem' }}>program_area</code> versus unlabeled spend. Tune
            tags in Spending or expense intake — Phil uses the same rollups in Financials mode.
          </p>
        </div>
        {warnUntagged ? (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.35rem 0.65rem',
              borderRadius: 999,
              background: 'rgba(251,191,36,0.12)',
              border: '1px solid rgba(251,191,36,0.45)',
              fontSize: '0.72rem',
              fontWeight: 700,
              color: 'var(--ml-color-warning)',
            }}
          >
            <AlertTriangle size={14} aria-hidden />
            High unallocated share
          </div>
        ) : null}
      </div>

      <div className="grid-3 gap-4" style={{ marginBottom: '1.25rem' }}>
        <div
          className="p-4 rounded-xl"
          style={{
            background: 'var(--ml-glass-surface-bg, rgba(120,116,104,0.10))',
            border: '1px solid var(--ml-glass-surface-border, rgba(120,116,104,0.22))',
          }}
        >
          <div className="text-xs font-bold uppercase text-secondary tracking-wide mb-2">
            Total expense (cash)
          </div>
          <div className="text-2xl font-black text-primary">{fmtUsd(snap.totalExpenseUsd)}</div>
          <div className="text-xs text-secondary mt-1">
            {snap.expenseTransactionCount} line items
          </div>
        </div>
        <div className="p-4 rounded-xl" style={FINANCIAL_ACCENT_SURFACE}>
          <div className="text-xs font-bold uppercase text-secondary tracking-wide mb-2">
            Mission-tagged share
          </div>
          <div className="text-2xl font-black text-primary">{missionShare}%</div>
          <div className="text-xs text-secondary mt-1">
            {fmtUsd(snap.programDirectUsd)} with program_area
          </div>
        </div>
        <div className="p-4 rounded-xl" style={FINANCIAL_NEUTRAL_SURFACE}>
          <div className="text-xs font-bold uppercase text-secondary tracking-wide mb-2">
            Unallocated / overhead-ish
          </div>
          <div className="text-2xl font-black text-primary">{snap.unallocatedPctOfExpense}%</div>
          <div className="text-xs text-secondary mt-1">
            {fmtUsd(snap.unallocatedUsd)} not tagged
          </div>
        </div>
      </div>

      <div>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.65rem' }}
        >
          <Activity size={16} color="var(--ml-color-border-subtle, #64748b)" />
          <span className="text-sm font-bold text-primary">Largest buckets</span>
        </div>
        <div className="flex-col gap-2">
          {topBuckets.map((b) => (
            <div
              key={b.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.5rem 0.65rem',
                borderRadius: 10,
                background: 'var(--ml-glass-surface-bg, rgba(120,116,104,0.10))',
                border: '1px solid var(--ml-color-border-subtle, #e5e7eb)',
              }}
            >
              <span className="text-sm text-primary truncate" title={b.label}>
                {b.label}
              </span>
              <span className="text-sm font-black text-primary" style={{ marginLeft: '0.75rem' }}>
                {fmtUsd(b.totalUsd)}
                <span
                  className="text-xs font-semibold text-secondary"
                  style={{ marginLeft: '0.35rem' }}
                >
                  ({b.pctOfExpense}%)
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

MissionCostOverviewPanel.propTypes = {
  transactions: PropTypes.arrayOf(PropTypes.object),
};

export default MissionCostOverviewPanel;
