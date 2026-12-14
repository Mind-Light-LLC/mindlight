import React from 'react';
import type { FinancialTransaction } from '@/types/financials';
import type { OrgMoneyRow } from '@/lib/jurisdiction/formatOrgMoney';
import { isConnectorSource } from '../../../utils/operatingFinanceModel';
import { formatTxnAmount, formatTxnDate } from './helpers';

export type MoneyEventRowSummaryProps = {
  txn: FinancialTransaction;
  org: OrgMoneyRow | null;
  /** What the row is still missing, from `classifyAttributionNeeds`. */
  needs: { missingProgram: boolean; missingCategory: boolean };
  /** Pre-computed match summary, or null when the row is unmatched. */
  matchLabel: string | null;
};

/**
 * The read-only left half of a money event row: what it was, when, where it came
 * from, and how much. Extracted from `MoneyEventRow` so the row component stays
 * under the modularity target; it holds no state and makes no decisions.
 */
const formatDateBadge = (iso: string | null | undefined): { month: string; day: string } | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return {
    month: d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase(),
    day: String(d.getUTCDate()).padStart(2, '0'),
  };
};

const openMappingsRule = () => {
  if (typeof window === 'undefined') return;
  window.history.pushState({}, '', '?tab=financials:mappings');
  window.dispatchEvent(new PopStateEvent('popstate'));
};

const MoneyEventRowSummary = ({ txn, org, needs, matchLabel }: MoneyEventRowSummaryProps) => {
  const badge = formatDateBadge(txn.transaction_date);
  const isCoded = !needs.missingProgram && !needs.missingCategory;
  const isSmsAsked = /sms|text/i.test(String(txn.source ?? ''));
  const canSetRule = Boolean(!isCoded && (txn.vendor_name || txn.description));

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
        {badge ? (
          <div
            data-testid="money-event-date-badge"
            style={{
              width: 38,
              height: 38,
              borderRadius: 8,
              border: '1px solid var(--ml-color-border-subtle)',
              background: 'var(--ml-color-surface-muted)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              lineHeight: 1.05,
            }}
          >
            <span
              style={{
                fontSize: '0.58rem',
                fontWeight: 700,
                color: 'var(--ml-color-text-muted)',
              }}
            >
              {badge.month}
            </span>
            <span
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--ml-color-text-primary)',
              }}
            >
              {badge.day}
            </span>
          </div>
        ) : null}
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              flexWrap: 'wrap',
              fontSize: '0.85rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            <span>{txn.description || txn.vendor_name || 'Expense'}</span>
            {isCoded ? (
              <span
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 600,
                  padding: '0.1rem 0.45rem',
                  borderRadius: 999,
                  background: 'var(--ml-color-border-subtle)',
                  color: 'var(--ml-color-text-muted)',
                }}
              >
                Coded
              </span>
            ) : isSmsAsked ? (
              <span
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 600,
                  padding: '0.1rem 0.45rem',
                  borderRadius: 999,
                  background: 'var(--ml-color-border-subtle)',
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                Asked by text
              </span>
            ) : null}
          </div>
          <div
            style={{
              fontSize: '0.7rem',
              color: 'var(--ml-color-text-muted, #888)',
              marginTop: 2,
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              flexWrap: 'wrap',
            }}
          >
            <span>
              {formatTxnDate(txn.transaction_date)}
              {isConnectorSource(txn.source) ? ` · ${String(txn.source)}` : null}
              {needs.missingProgram ? ' · needs program' : null}
              {needs.missingCategory ? ' · needs category' : null}
              {matchLabel ? ` · ${matchLabel}` : null}
            </span>
            {canSetRule ? (
              <button
                type="button"
                onClick={openMappingsRule}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  color: 'var(--ml-color-text-primary)',
                  textDecoration: 'underline',
                }}
              >
                Set a rule
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <div
        style={{
          fontSize: '0.9rem',
          fontWeight: 800,
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        {formatTxnAmount(txn.amount, org)}
      </div>
    </>
  );
};

export default MoneyEventRowSummary;
