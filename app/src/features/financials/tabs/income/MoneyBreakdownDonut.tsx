import React from 'react';
import { PieChart } from 'lucide-react';
import { colors } from '@styles/tokens';
import { FINANCIAL_NEUTRAL_SURFACE, FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
import type { FinancialCompositionRollup } from '../../utils/aggregateFinancialComposition';
import { buildMoneyDonutSlices, isUnassignedLabel, type MoneyDonutEntry } from './moneyDonutModel';
import { DonutSvg, LegendRow } from './MoneyDonutPresentation';
import { IncompleteVendorSpendError, useVendorSpend } from './useVendorSpend';
import { UnverifiedVendorSpend } from './UnverifiedVendorSpend';
import { fmtUsdCompact } from './programMoneyModel';

export type MoneyDonutDimension = 'program' | 'vendor';

export interface MoneyBreakdownDonutProps {
  nonprofitId?: string | null;
  /** Donation composition (labels already resolved by MoneyInTab). */
  rollup?: FinancialCompositionRollup;
  /** Routes to Operations → Spending (vendors + attribution inbox). */
  onOpenSpending?: () => void;
}

const MoneyBreakdownDonut = ({ nonprofitId, rollup, onOpenSpending }: MoneyBreakdownDonutProps) => {
  const [dimension, setDimension] = React.useState<MoneyDonutDimension>('program');

  const isVendor = dimension === 'vendor';
  const vendorSpend = useVendorSpend(nonprofitId, isVendor);

  const { slices, totalUsd } = React.useMemo(() => {
    if (dimension === 'program') {
      const entries: MoneyDonutEntry[] = (rollup?.byProgram ?? []).map((p) => ({
        key: p.key,
        label: p.label,
        amountUsd: p.amount,
        isUnassigned: isUnassignedLabel(p.label),
      }));
      return buildMoneyDonutSlices(entries, 5, 'programs');
    }
    return vendorSpend.data ?? { slices: [], totalUsd: 0 };
  }, [dimension, rollup, vendorSpend.data]);

  const loading = isVendor && vendorSpend.isFetching;
  const errored = isVendor && vendorSpend.isError;

  const emptyCopy = isVendor
    ? 'No paid vendor invoices recorded yet. Record paid invoices under Spending to see who your money goes to.'
    : 'No attributed donations yet. Tag donations with a program to see where your funding lives.';

  return (
    <section
      aria-label={isVendor ? 'Spend by vendor' : 'Money in by program'}
      style={{
        padding: '1rem 1.1rem',
        borderRadius: '20px',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        boxShadow: '0 6px 28px rgba(15, 23, 42, 0.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        height: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <PieChart size={17} color={FINANCIAL_TAB_ACCENT} aria-hidden />
          <span
            style={{
              fontSize: '0.82rem',
              fontWeight: 800,
              color: 'var(--ml-color-text-primary, #0f172a)',
            }}
          >
            {isVendor ? 'Spend by vendor' : 'Money in by program'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.3rem' }}>
          {(
            [
              { id: 'program', label: 'Programs' },
              { id: 'vendor', label: 'Vendors' },
            ] as const
          ).map((d) => {
            const active = dimension === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setDimension(d.id)}
                className="btn-reset"
                aria-pressed={active}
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

      {isVendor && !nonprofitId ? (
        <p>Choose a workspace to see vendor spend.</p>
      ) : loading ? (
        <p
          role="status"
          style={{ margin: 0, fontSize: '0.76rem', color: 'var(--ml-color-text-muted, #94a3b8)' }}
        >
          Loading vendor spend…
        </p>
      ) : errored ? (
        <div role="alert" style={{ fontSize: '0.76rem', color: 'var(--ml-color-warning)' }}>
          <p>
            {vendorSpend.error instanceof IncompleteVendorSpendError
              ? 'Vendor spend is unavailable because the invoice or vendor list is incomplete.'
              : 'Could not load vendor spend. Retry to check the invoice records.'}
          </p>
          <button
            type="button"
            className="btn-reset"
            style={{ color: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}
            onClick={() => void vendorSpend.refetch()}
          >
            Retry
          </button>
        </div>
      ) : slices.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: '0.76rem',
            color: 'var(--ml-color-text-muted, #94a3b8)',
            lineHeight: 1.45,
          }}
        >
          {emptyCopy}
        </p>
      ) : (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '1rem',
            alignItems: 'center',
            flex: 1,
          }}
        >
          <div style={{ position: 'relative', flex: '0 0 138px', aspectRatio: '1 / 1' }}>
            <DonutSvg
              slices={slices}
              ariaLabel={`${isVendor ? 'Vendor spend' : 'Money in by program'}: ${slices
                .map((s) => `${s.label} ${Math.round(s.pct)}%`)
                .join(', ')}`}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
              }}
            >
              <span
                style={{
                  fontSize: '0.55rem',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: 'var(--ml-color-text-muted, #94a3b8)',
                }}
              >
                {isVendor ? 'Paid invoices' : 'Money in'}
              </span>
              <span
                style={{
                  fontSize: '1.15rem',
                  fontWeight: 800,
                  color: 'var(--ml-color-text-primary, #0f172a)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {fmtUsdCompact(totalUsd)}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: '1 1 220px' }}>
            {slices.map((s) => (
              <LegendRow key={s.key} s={s} />
            ))}
          </div>
        </div>
      )}

      {isVendor && !loading && !errored && nonprofitId && vendorSpend.data ? (
        <UnverifiedVendorSpend vendors={vendorSpend.data.unverifiedVendors} />
      ) : null}

      {onOpenSpending ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            borderTop: '1px solid rgba(15, 23, 42, 0.06)',
            paddingTop: '0.65rem',
          }}
        >
          <button
            type="button"
            onClick={onOpenSpending}
            className="btn-reset"
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              color: FINANCIAL_TAB_ACCENT,
              background: colors.successTint12,
              border: `1px solid ${colors.successTint18}`,
              borderRadius: '999px',
              padding: '0.35rem 0.8rem',
              cursor: 'pointer',
            }}
          >
            {isVendor ? 'Manage vendors →' : 'Review attribution →'}
          </button>
        </div>
      ) : null}
    </section>
  );
};

export default MoneyBreakdownDonut;
