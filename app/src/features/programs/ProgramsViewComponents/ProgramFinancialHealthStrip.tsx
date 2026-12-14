import React from 'react';
import { typography } from '@styles/tokens';
import {
  HEALTH_LABEL,
  fmtUsd,
  type ProgramFinancials,
  type ProgramHealth,
} from '../utils/programFinancialHealth';

/** Semantic health colours — kept separate from the emerald Programs accent. */
const HEALTH_COLOR: Record<ProgramHealth, string> = {
  good: 'var(--ml-color-success)',
  watch: 'var(--ml-color-warning)',
  risk: 'var(--ml-color-danger)',
  unknown: 'var(--ml-color-text-muted)',
};
const GOLD = 'var(--ml-color-accent-gold)';
const HAIR = 'rgba(20,30,22,0.08)';

type Props = { financials: ProgramFinancials & { health: ProgramHealth } };

/**
 * Read-only financial-health stripe for a program card: money-in / spend / net,
 * a spend-vs-budget bar, and grant coverage. Missing signals render as em-dashes
 * (never invented). Used by the Portfolio; the classic directory card omits it.
 */
export const ProgramFinancialHealthStrip: React.FC<Props> = ({ financials }) => {
  const { moneyIn, spend, budget, coverage, health } = financials;
  const healthColor = HEALTH_COLOR[health];
  const net = typeof moneyIn === 'number' && typeof spend === 'number' ? moneyIn - spend : null;
  const spendPct =
    typeof spend === 'number' && typeof budget === 'number' && budget > 0
      ? Math.min(100, Math.round((spend / budget) * 100))
      : null;
  const overBudget = typeof spend === 'number' && typeof budget === 'number' && spend > budget;
  const spendBarColor = overBudget ? HEALTH_COLOR.risk : healthColor;

  const stat = (label: string, value: string, color?: string) => (
    <div style={{ flex: 1 }}>
      <div
        style={{
          fontSize: '0.62rem',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: 'var(--ml-color-text-muted)',
          fontWeight: 700,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: '0.98rem',
          fontWeight: 700,
          marginTop: '2px',
          color: color ?? 'var(--ml-color-text-primary)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </div>
    </div>
  );

  return (
    <div style={{ marginTop: '1rem', fontFamily: typography.family }}>
      {/* health pill */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: 700,
            padding: '3px 10px',
            borderRadius: 999,
            color: healthColor,
            background: `${healthColor}1f`,
          }}
        >
          {HEALTH_LABEL[health]}
        </span>
      </div>

      {/* money in / spend / net */}
      <div style={{ display: 'flex', gap: '0.75rem' }}>
        {stat('Money in', fmtUsd(moneyIn))}
        {stat('Spend', fmtUsd(spend))}
        {stat(
          'Net',
          net === null ? '—' : fmtUsd(net),
          net === null ? undefined : net >= 0 ? HEALTH_COLOR.good : HEALTH_COLOR.risk,
        )}
      </div>

      {/* spend vs budget */}
      {typeof budget === 'number' && budget > 0 ? (
        <div style={{ marginTop: '0.75rem' }}>
          <div
            style={{
              position: 'relative',
              height: '20px',
              borderRadius: '8px',
              background: 'var(--ml-glass-surface-bg)',
              border: `1px solid ${HAIR}`,
              overflow: 'hidden',
            }}
          >
            {spendPct !== null ? (
              <div
                style={{
                  position: 'absolute',
                  inset: '0 auto 0 0',
                  width: `${spendPct}%`,
                  background: spendBarColor,
                }}
              />
            ) : null}
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.68rem',
              color: 'var(--ml-color-text-muted)',
              marginTop: '5px',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <span>{spend === null ? 'No tagged spend yet' : `${fmtUsd(spend)} spent`}</span>
            <span>budget {fmtUsd(budget)}</span>
          </div>
        </div>
      ) : null}

      {/* grant coverage */}
      {coverage !== null ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginTop: '0.65rem',
            fontSize: '0.72rem',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          <span>Grant coverage</span>
          <span
            style={{
              flex: 1,
              height: '6px',
              borderRadius: 999,
              background: HAIR,
              overflow: 'hidden',
            }}
          >
            <span
              style={{
                display: 'block',
                height: '100%',
                width: `${coverage}%`,
                background: GOLD,
              }}
            />
          </span>
          <strong style={{ color: 'var(--ml-color-text-primary)' }}>{coverage}%</strong>
        </div>
      ) : null}
    </div>
  );
};
