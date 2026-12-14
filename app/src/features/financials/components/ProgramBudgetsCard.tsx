import React, { useEffect, useState } from 'react';
import { Target, AlertTriangle } from 'lucide-react';
import { line } from '@styles/palette';
import FinanceCard from './FinanceCard';
import { useProgramBudgets, type ProgramBudgetRow } from '../hooks/useProgramBudgets';

/**
 * Program budget vs actual, planned by hand.
 *
 * Slice 0.4d. Every program the org has gets a row whether or not anything is
 * planned for it, and the planned figure is editable in place (saved on blur),
 * so a director can put a real number against a real program in seconds without
 * meeting the word "budget period" first. Actual is spend already coded to that
 * program, so the two halves of the row come from the same tables an
 * integration would later fill.
 */

export interface ProgramBudgetsCardProps {
  nonprofitId: string | undefined | null;
}

const money = (n: number): string =>
  `$${Math.round(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

const inputBox: React.CSSProperties = {
  border: `1px solid ${line.base}`,
  background: 'var(--ml-glass-surface-bg, transparent)',
  borderRadius: '9px',
  padding: '0.45rem 0.6rem',
  fontFamily: 'inherit',
  fontSize: '0.88rem',
  color: 'var(--ml-color-text-primary)',
  minHeight: '36px',
  width: '110px',
  textAlign: 'right',
};

const muted: React.CSSProperties = { color: 'var(--ml-color-text-muted)', fontSize: '0.8rem' };

/** Share of the plan already spent, clamped so an overspend still draws a full bar. */
function spentFraction(row: ProgramBudgetRow): number {
  if (row.planned <= 0) return 0;
  return Math.min(row.actual / row.planned, 1);
}

const ProgramBudgetsCard = ({ nonprofitId }: ProgramBudgetsCardProps) => {
  const { rows, totalPlanned, totalActual, loading, error, saving, setPlanned } =
    useProgramBudgets(nonprofitId);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setDrafts(
      Object.fromEntries(rows.map((r) => [r.programId, r.planned > 0 ? String(r.planned) : ''])),
    );
  }, [rows]);

  const commit = async (row: ProgramBudgetRow) => {
    const raw = (drafts[row.programId] ?? '').trim();
    if (raw === '') {
      if (row.planned > 0) await setPlanned(row.programId, null);
      return;
    }
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount < 0 || amount === row.planned) return;
    await setPlanned(row.programId, amount);
  };

  const planned =
    !loading && !error && rows.length > 0
      ? `${money(totalActual)} spent of ${money(totalPlanned)} planned`
      : undefined;

  return (
    <FinanceCard
      icon={Target}
      title="Program budgets"
      trailing={planned}
      data-testid="program-budgets-card"
    >
      {loading ? <p style={muted}>Loading program budgets...</p> : null}

      {/* A failed read must never render as "nothing planned". */}
      {!loading && error ? (
        <div
          role="alert"
          style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', ...muted }}
        >
          <AlertTriangle size={15} color="var(--ml-color-danger)" aria-hidden />
          <span>
            Program budgets could not be loaded. This is a read failure, not an empty plan; anything
            already planned is still saved.
          </span>
        </div>
      ) : null}

      {!loading && !error && rows.length === 0 ? (
        <p style={muted}>
          No programs yet. Add a program in the Programs workspace and it will appear here ready to
          plan against.
        </p>
      ) : null}

      {!loading && !error && rows.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          {rows.map((row) => {
            const over = row.planned > 0 && row.variance < 0;
            return (
              <div key={row.programId}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: 600,
                      color: 'var(--ml-color-text-primary)',
                    }}
                  >
                    {row.programName}
                  </span>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span style={{ ...muted, fontSize: '0.75rem' }}>Planned</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="decimal"
                      aria-label={`Planned amount for ${row.programName}`}
                      disabled={saving}
                      placeholder="Not set"
                      value={drafts[row.programId] ?? ''}
                      onChange={(e) =>
                        setDrafts((d) => ({ ...d, [row.programId]: e.target.value }))
                      }
                      onBlur={() => void commit(row)}
                      style={inputBox}
                    />
                  </label>
                </div>
                <div
                  aria-hidden="true"
                  style={{
                    height: '0.3rem',
                    borderRadius: '999px',
                    background: 'var(--ml-glass-surface-bg, rgba(120,116,104,0.14))',
                    overflow: 'hidden',
                    margin: '0.35rem 0 0.25rem',
                  }}
                >
                  <div
                    style={{
                      width: `${spentFraction(row) * 100}%`,
                      height: '100%',
                      background: over ? 'var(--ml-color-danger)' : 'var(--ml-color-success)',
                    }}
                  />
                </div>
                <span style={muted}>
                  {row.planned > 0
                    ? `${money(row.actual)} spent · ${
                        over ? `${money(-row.variance)} over` : `${money(row.variance)} left`
                      }`
                    : `${money(row.actual)} spent · nothing planned yet`}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </FinanceCard>
  );
};

export default ProgramBudgetsCard;
