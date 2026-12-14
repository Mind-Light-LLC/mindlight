import React from 'react';
import { CalendarClock, ListChecks, Sparkles } from 'lucide-react';
import FinanceCard from '../FinanceCard';
import cardStyles from '../financeCard.module.css';
import { FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
import { openPhilExpenseClassify } from '../../tabs/spending/openPhilExpenseClassify';
import type { CodingQueueModel, ObligationRow, ObligationsModel } from './overviewBoardModel';

export interface ObligationsCardProps {
  model: ObligationsModel;
  onOpenSpending: () => void;
  onOpenFunds: () => void;
  readFailed?: boolean;
}

export interface CodingQueueCardProps {
  model: CodingQueueModel;
  nonprofitId?: string | null;
  onOpenInbox: () => void;
  readFailed?: boolean;
}

const money = (n: number): string =>
  `$${Math.round(Math.max(0, n)).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

function dispatchPhilPrompt(prompt: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt,
        modeKey: 'phil',
        submitImmediately: true,
      },
    }),
  );
}

function badgeStyle(tone: ObligationRow['tone']): React.CSSProperties {
  if (tone === 'emerald') {
    return {
      border: '1px solid color-mix(in srgb, var(--ml-workspace-accent) 28%, transparent)',
      background: 'color-mix(in srgb, var(--ml-workspace-accent) 12%, transparent)',
      color: 'var(--ml-finance-series-2)',
    };
  }
  if (tone === 'amber') {
    return {
      border: '1px solid color-mix(in srgb, var(--ml-color-warning) 35%, transparent)',
      background: 'color-mix(in srgb, var(--ml-color-warning) 14%, transparent)',
      color: 'var(--ml-color-warning)',
    };
  }
  return {
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-surface-muted)',
    color: 'var(--ml-color-text-muted)',
  };
}

export function ObligationsCard({
  model,
  onOpenSpending,
  onOpenFunds,
  readFailed = false,
}: ObligationsCardProps): React.ReactElement {
  const trailing = !readFailed ? (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
      <span>{model.dueIn30DaysCount} due in 30 days</span>
      <button
        type="button"
        onClick={onOpenSpending}
        style={{
          border: '1px solid var(--ml-color-border-subtle)',
          borderRadius: '999px',
          padding: '0.2rem 0.55rem',
          fontSize: '0.68rem',
          fontWeight: 700,
          background: 'var(--ml-color-surface-muted)',
          color: 'var(--ml-color-text-primary)',
          cursor: 'pointer',
        }}
      >
        All {model.totalCount}
      </button>
    </span>
  ) : undefined;

  return (
    <FinanceCard
      icon={CalendarClock}
      title="Obligations"
      trailing={trailing}
      data-testid="obligations-card"
    >
      {readFailed ? (
        <p
          role="note"
          style={{
            margin: 0,
            fontSize: '0.82rem',
            lineHeight: 1.5,
            color: 'var(--ml-color-text-muted)',
          }}
        >
          Obligation coverage is unavailable until cash and spending reads complete.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {model.rows.map((row) => (
            <div
              key={row.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.65rem 0.8rem',
                borderRadius: '11px',
                border: row.dashed
                  ? '1px dashed var(--ml-color-border-subtle)'
                  : '1px solid var(--ml-color-border-subtle)',
                background: 'var(--ml-color-surface-muted)',
              }}
            >
              <div
                style={{
                  ...badgeStyle(row.tone),
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '44px',
                  height: '44px',
                  borderRadius: '9px',
                  flexShrink: 0,
                }}
              >
                <span style={{ fontSize: '0.6rem', fontWeight: 800, letterSpacing: '0.04em' }}>
                  {row.monthShort}
                </span>
                <span
                  style={{
                    fontSize: '0.95rem',
                    fontWeight: 800,
                    lineHeight: 1.05,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {row.dayNumber}
                </span>
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--ml-color-text-primary)',
                  }}
                >
                  {row.title}
                </div>
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--ml-color-text-muted)',
                    marginTop: '0.1rem',
                  }}
                >
                  {row.detail}
                </div>
              </div>

              {row.statusLabel ? (
                <span
                  style={{
                    padding: '0.2rem 0.55rem',
                    borderRadius: '999px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: 'var(--ml-finance-series-2)',
                    background: 'color-mix(in srgb, var(--ml-workspace-accent) 12%, transparent)',
                    border:
                      '1px solid color-mix(in srgb, var(--ml-workspace-accent) 28%, transparent)',
                    flexShrink: 0,
                  }}
                >
                  {row.statusLabel}
                </span>
              ) : row.philPrompt ? (
                <button
                  type="button"
                  onClick={() => {
                    dispatchPhilPrompt(row.philPrompt!);
                    if (row.key === 'restricted-spenddown') onOpenFunds();
                  }}
                  style={{
                    padding: '0.3rem 0.65rem',
                    borderRadius: '8px',
                    border:
                      '1px solid color-mix(in srgb, var(--ml-color-warning) 35%, transparent)',
                    background: 'color-mix(in srgb, var(--ml-color-warning) 12%, transparent)',
                    color: 'var(--ml-color-warning)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  Ask Phil
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </FinanceCard>
  );
}

export function CodingQueueCard({
  model,
  nonprofitId,
  onOpenInbox,
  readFailed = false,
}: CodingQueueCardProps): React.ReactElement {
  const trailing = !readFailed ? (
    <span>
      {model.uncodedCount} of {model.totalExpenseCount} charges still uncoded
      {model.uncodedAmountUsd > 0 ? ` · ${money(model.uncodedAmountUsd)} waiting` : ''}
    </span>
  ) : undefined;

  const handleCodeWithPhil = () => {
    if (model.firstUncoded && nonprofitId) {
      openPhilExpenseClassify({
        transactionId: model.firstUncoded.id,
        nonprofitId,
        description: model.firstUncoded.description,
        vendorName: model.firstUncoded.vendorName,
      });
    } else {
      dispatchPhilPrompt(
        'Walk me through our uncoded spending charges so I can pick their program and 990 class.',
      );
    }
    onOpenInbox();
  };

  return (
    <FinanceCard
      icon={ListChecks}
      title="Coding queue"
      trailing={trailing}
      data-testid="coding-queue-card"
    >
      {readFailed ? (
        <p
          role="note"
          style={{
            margin: 0,
            fontSize: '0.82rem',
            lineHeight: 1.5,
            color: 'var(--ml-color-text-muted)',
          }}
        >
          Coding queue counts are unavailable until transaction reads complete.
        </p>
      ) : (
        <div className={cardStyles.twoColEven}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.75rem 0.9rem',
              borderRadius: '11px',
              border: '1px solid var(--ml-color-border-subtle)',
              background: 'var(--ml-color-surface-muted)',
            }}
          >
            <Sparkles
              size={16}
              aria-hidden
              style={{ color: 'var(--ml-finance-series-2)', flexShrink: 0 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                {model.matchedCount > 0
                  ? `${model.matchedCount} ${model.matchedCount === 1 ? 'charge' : 'charges'} matched to obligations`
                  : 'Match charges to open invoices'}
              </div>
              <div
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-muted)',
                  marginTop: '0.1rem',
                }}
              >
                {model.matchedCount > 0
                  ? `${money(model.matchedAmountUsd)} reconciled across vendor invoices, payroll, or overhead.`
                  : 'Reconcile bank and books lines against open vendor bills and payroll.'}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenInbox}
              style={{
                padding: '0.4rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--ml-color-border-subtle)',
                background: 'transparent',
                color: 'var(--ml-color-text-primary)',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {model.matchedCount > 0 ? `Review ${model.matchedCount}` : 'Open matches'}
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.75rem 0.9rem',
              borderRadius: '11px',
              border: '1px solid var(--ml-color-border-subtle)',
              background: 'var(--ml-color-surface-muted)',
            }}
          >
            <Sparkles
              size={16}
              aria-hidden
              style={{ color: 'var(--ml-finance-series-2)', flexShrink: 0 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                {model.uncodedCount > 0
                  ? `${model.uncodedCount} ${model.uncodedCount === 1 ? 'charge needs' : 'charges need'} a program or fund`
                  : 'All recent charges are coded'}
              </div>
              <div
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-muted)',
                  marginTop: '0.1rem',
                }}
              >
                {model.uncodedCount > 0
                  ? `${money(model.uncodedAmountUsd)} waiting. Phil asks one question each and codes them as you confirm.`
                  : 'Every recorded expense has a program or obligation match.'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCodeWithPhil}
              style={{
                padding: '0.4rem 0.8rem',
                borderRadius: '8px',
                border: 'none',
                background: FINANCIAL_TAB_ACCENT,
                color: '#fff',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Code with Phil
            </button>
          </div>
        </div>
      )}
    </FinanceCard>
  );
}
