import React from 'react';
import { PieChart } from 'lucide-react';
import type { FinancialCompositionRollup } from '../utils/aggregateFinancialComposition';
import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';

type Props = {
  rollup: FinancialCompositionRollup | null | undefined;
  restrictionSource?: 'fund_ledger' | 'plaid_proxy';
  /**
   * True when a donations / grants / funds read FAILED. Without this the
   * component had no error branch at all, so a broken read rendered as
   * "No donation or grant mix to show yet", which is a claim about the org.
   */
  readFailed?: boolean;
};

const fmtK = (n: number) =>
  n >= 1000 ? `$${(n / 1000).toFixed(1)}K` : `$${Math.round(n).toLocaleString()}`;

const BarRow = ({
  label,
  amount,
  total,
  color,
}: {
  label: string;
  amount: number;
  total: number;
  color: string;
}) => {
  const pct = total > 0 ? Math.min(100, (amount / total) * 100) : 0;
  return (
    <div style={{ marginBottom: '0.65rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.72rem',
          fontWeight: 650,
          color: 'var(--ml-color-text-primary)',
          marginBottom: '0.2rem',
        }}
      >
        <span>{label}</span>
        <span style={{ color: 'var(--ml-color-text-muted, #64748b)' }}>{fmtK(amount)}</span>
      </div>
      <div
        style={{
          height: '6px',
          borderRadius: '4px',
          background: 'var(--ml-glass-surface-bg, rgba(120,116,104,0.14))',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            borderRadius: '4px',
            background: color,
            transition: 'width 0.35s ease',
          }}
        />
      </div>
    </div>
  );
};

export const RevenueCompositionOverview: React.FC<Props> = ({
  rollup,
  restrictionSource = 'plaid_proxy',
  readFailed = false,
}) => {
  if (!rollup) return null;

  const dr = rollup.donationRestriction;
  const restrictionTotal =
    dr.unrestricted + dr.temporarilyRestricted + dr.permanentlyRestricted + dr.unknown;
  const grantsSignal =
    (rollup.grants.awarded ?? 0) + (rollup.grants.pending ?? 0) + (rollup.grants.count ?? 0);
  const hasMix = restrictionTotal > 0 || grantsSignal > 0;

  const topPrograms = rollup.byProgram.slice(0, 5);
  const topCampaigns = rollup.byCampaign.slice(0, 5);

  return (
    <section
      aria-label="Revenue mix"
      style={{
        padding: '1rem 1.1rem 1.15rem',
        marginBottom: '1.25rem',
        borderRadius: '22px',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        background: 'var(--ml-glass-surface-bg, rgba(120,116,104,0.10))',
        boxShadow: '0 10px 36px rgba(15, 23, 42, 0.07)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.85rem' }}
      >
        <PieChart size={18} color={FINANCIAL_TAB_ACCENT} aria-hidden />
        <h3
          style={{
            margin: 0,
            fontSize: '1.05rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, #0f172a)',
            letterSpacing: '-0.02em',
          }}
        >
          Revenue mix
        </h3>
      </div>
      <p
        style={{
          margin: '0 0 0.85rem',
          fontSize: '0.74rem',
          color: 'var(--ml-color-text-muted, #64748b)',
          lineHeight: 1.45,
        }}
      >
        Donations rolled up by restriction bucket, plus grants pipeline.
        {restrictionSource === 'plaid_proxy'
          ? ' Cash panel splits still mirror bank accounts until fund ledger coverage grows.'
          : ' Cash splits align with nonprofit fund balances where available.'}
      </p>

      {readFailed ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: '0.82rem',
            color: 'var(--ml-color-text-muted, #64748b)',
            lineHeight: 1.5,
          }}
        >
          Revenue mix could not be loaded. This is a read failure, not an empty mix.
        </p>
      ) : null}

      {!hasMix && !readFailed ? (
        <p
          style={{
            margin: 0,
            fontSize: '0.82rem',
            color: 'var(--ml-color-text-muted, #64748b)',
            lineHeight: 1.5,
          }}
        >
          No donation or grant mix to show yet. Connect receipts or sync books and the restriction
          split and pipeline fill here.
        </p>
      ) : null}

      {hasMix ? (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem',
            }}
          >
            <div
              style={{
                padding: '0.75rem',
                borderRadius: '14px',
                background: 'var(--ml-glass-surface-bg, rgba(120,116,104,0.14))',
                border: '1px solid rgba(15, 23, 42, 0.06)',
              }}
            >
              <div
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  color: 'var(--ml-color-text-muted, #64748b)',
                  marginBottom: '0.5rem',
                }}
              >
                DONATION RESTRICTION
              </div>
              <BarRow
                label="Unrestricted"
                amount={dr.unrestricted}
                total={restrictionTotal || 1}
                color={FINANCIAL_TAB_ACCENT}
              />
              <BarRow
                label="Temporarily restricted"
                amount={dr.temporarilyRestricted}
                total={restrictionTotal || 1}
                color="#22c55e"
              />
              <BarRow
                label="Permanently restricted"
                amount={dr.permanentlyRestricted}
                total={restrictionTotal || 1}
                color="#22c55e"
              />
              <BarRow
                label="Unclassified"
                amount={dr.unknown}
                total={restrictionTotal || 1}
                color="var(--ml-color-border-subtle, #94a3b8)"
              />
            </div>

            <div
              style={{
                padding: '0.75rem',
                borderRadius: '14px',
                background: 'var(--ml-glass-surface-bg, rgba(120,116,104,0.14))',
                border: '1px solid rgba(15, 23, 42, 0.06)',
              }}
            >
              <div
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  color: 'var(--ml-color-text-muted, #64748b)',
                  marginBottom: '0.5rem',
                }}
              >
                GRANTS PIPELINE
              </div>
              <div
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--ml-color-text-primary)',
                  lineHeight: 1.55,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Awarded (tracked)</span>
                  <strong>{fmtK(rollup.grants.awarded)}</strong>
                </div>
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem' }}
                >
                  <span>Pending / submitted</span>
                  <strong>{fmtK(rollup.grants.pending)}</strong>
                </div>
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem' }}
                >
                  <span>Open requests</span>
                  <strong>{rollup.grants.count}</strong>
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: '1rem',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '0.85rem',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  color: 'var(--ml-color-text-muted, #64748b)',
                  marginBottom: '0.45rem',
                }}
              >
                TOP PROGRAMS (DONATIONS)
              </div>
              {topPrograms.length === 0 ? (
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.72rem',
                    color: 'var(--ml-color-text-muted, #94a3b8)',
                  }}
                >
                  No attributed program donations yet.
                </p>
              ) : (
                topPrograms.map((row) => (
                  <div
                    key={row.key}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.74rem',
                      padding: '0.35rem 0',
                      borderBottom: '1px solid rgba(15, 23, 42, 0.05)',
                    }}
                  >
                    <span style={{ fontWeight: 600, color: 'var(--ml-color-text-primary)' }}>
                      {row.label}
                    </span>
                    <span style={{ color: 'var(--ml-color-text-muted, #64748b)' }}>
                      {fmtK(row.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div>
              <div
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  color: 'var(--ml-color-text-muted, #64748b)',
                  marginBottom: '0.45rem',
                }}
              >
                TOP CAMPAIGNS (DONATIONS)
              </div>
              {topCampaigns.length === 0 ? (
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.72rem',
                    color: 'var(--ml-color-text-muted, #94a3b8)',
                  }}
                >
                  No campaign tags on donations yet.
                </p>
              ) : (
                topCampaigns.map((row) => (
                  <div
                    key={row.key}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.74rem',
                      padding: '0.35rem 0',
                      borderBottom: '1px solid rgba(15, 23, 42, 0.05)',
                    }}
                  >
                    <span style={{ fontWeight: 600, color: 'var(--ml-color-text-primary)' }}>
                      {row.label}
                    </span>
                    <span style={{ color: 'var(--ml-color-text-muted, #64748b)' }}>
                      {fmtK(row.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
};
