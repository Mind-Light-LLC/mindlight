import React, { useMemo } from 'react';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { formatDay, formatMoney } from './pledgeModel';
import { GRACE_DAYS, deriveSustainers, sustainerTotals } from './recurringModel';

/** How a donor's own interval reads in the context line. */
const CADENCE_WORD: Record<number, string> = { 1: 'monthly', 3: 'quarterly', 12: 'annual' };

interface RecurringPanelProps {
  /** Raw donation rows, narrowed by the derivation rather than by this view. */
  donations: unknown[];
}

/**
 * Recurring givers, derived from recorded gifts.
 *
 * The honesty this surface owes: there is no subscription record in this
 * system. `recurring_series_id` is null on every recurring gift, so these rows
 * are groupings of past gifts by donor, and the "expected" date is arithmetic
 * on the last one. Nothing here is a scheduled charge, and the copy says so
 * rather than leaving the reader to assume otherwise.
 */
export function RecurringPanel({ donations }: RecurringPanelProps) {
  const sustainers = useMemo(() => deriveSustainers(donations), [donations]);
  const totals = useMemo(() => sustainerTotals(sustainers), [sustainers]);

  if (sustainers.length === 0) {
    return (
      <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, color: T.muted }}>
        No gifts are marked as recurring yet.
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      <p
        style={{ margin: 0, fontSize: '0.74rem', fontWeight: 600, color: T.faint, lineHeight: 1.5 }}
      >
        Derived from gift history, not from a payment subscription. Expected dates are estimated
        from each donor&apos;s last gift and their own cadence; nothing here is scheduled to charge,
        and past due means {GRACE_DAYS} days beyond that expected date.
      </p>
      <p style={{ margin: 0, fontSize: '0.76rem', fontWeight: 700, color: T.muted }}>
        {totals.onCadence} on cadence · {totals.missed} past due
        {totals.estimatedMonthly > 0
          ? ` · ${formatMoney(totals.estimatedMonthly)} estimated next month, from their most recent gifts`
          : ''}
      </p>

      {sustainers.map((sustainer) => (
        <div
          key={sustainer.key}
          style={{
            padding: '0.7rem 1rem',
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 800, color: T.ink }}>
              {sustainer.name}
            </span>
            <span
              style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: T.muted }}
            >
              <span style={{ color: T.ink, fontWeight: 800 }}>
                {formatMoney(sustainer.latestAmount)}
              </span>{' '}
              latest {CADENCE_WORD[sustainer.intervalMonths] ?? 'recurring'} gift ·{' '}
              {sustainer.monthsGiven} month
              {sustainer.monthsGiven === 1 ? '' : 's'} given · last {formatDay(sustainer.lastGift)}
            </span>
          </span>
          <span style={{ flexShrink: 0, textAlign: 'right' }}>
            <span
              style={{
                display: 'block',
                fontSize: '0.7rem',
                fontWeight: 800,
                color: sustainer.missed ? T.warning : T.muted,
              }}
            >
              {sustainer.missed ? 'Nothing since expected' : 'On cadence'}
            </span>
            <span style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: T.faint }}>
              expected {formatDay(sustainer.expectedNext)}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

export default RecurringPanel;
