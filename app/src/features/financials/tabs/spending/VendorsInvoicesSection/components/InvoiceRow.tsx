import React from 'react';

import { INVOICE_NEXT_ACTION, INVOICE_STATUSES } from '../constants';
import { chrome } from '../styles/workplaceChrome';
import type { InvoiceRecord } from '../types';
import { formatApprovalAmount } from '../../../../approvals/approvalMoney';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../../theme/financialGlassTheme';
export type InvoiceRowModel = InvoiceRecord;

export interface InvoiceRowProps {
  invoice: InvoiceRowModel;
  matchLabel?: string | null;
  actionBusy?: boolean;
  onLifecycleAction?: (invoice: InvoiceRowModel, nextStatus: string) => void;
  onReview?: (invoice: InvoiceRowModel) => void;
}

const InvoiceRow = ({
  invoice,
  matchLabel,
  actionBusy,
  onLifecycleAction,
  onReview,
}: InvoiceRowProps) => {
  const status = INVOICE_STATUSES[invoice.status] || INVOICE_STATUSES.draft;
  const isOverdue =
    invoice.status !== 'paid' && invoice.due_date && new Date(invoice.due_date) < new Date();
  const displayStatus = isOverdue ? INVOICE_STATUSES.overdue : status;
  const next = INVOICE_NEXT_ACTION[invoice.status] || null;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '1.4fr 1.6fr 0.9fr 1.1fr 1fr 1.2fr',
        gap: '0.75rem',
        padding: '1rem 1.25rem',
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        alignItems: 'center',
        borderBottom: '1px solid rgba(0,0,0,0.04)',
      }}
    >
      <div>
        <div
          style={{
            fontSize: '0.85rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
          }}
        >
          {invoice.vendors?.name || 'Unknown'}
        </div>
        {invoice.invoice_number && (
          <div style={{ fontSize: '0.7rem', color: 'var(--ml-color-text-muted, #888)' }}>
            INV-{invoice.invoice_number}
          </div>
        )}
      </div>
      <div style={{ fontSize: '0.8rem', color: 'var(--ml-color-text-muted, #666)' }}>
        {invoice.description || '—'}
        {matchLabel ? (
          <div style={{ fontSize: '0.68rem', color: '#059669', fontWeight: 600, marginTop: 2 }}>
            {matchLabel}
          </div>
        ) : null}
      </div>
      <div style={{ fontSize: '0.78rem', color: 'var(--ml-color-text-muted, #888)' }}>
        {invoice.due_date
          ? new Date(invoice.due_date).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            })
          : '—'}
      </div>
      <div>
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: '700',
            padding: '0.3rem 0.65rem',
            borderRadius: '8px',
            background: displayStatus.bg,
            color: displayStatus.color,
            textTransform: 'uppercase',
            letterSpacing: '0.03em',
          }}
        >
          {displayStatus.label}
        </span>
      </div>
      <div
        style={{
          textAlign: 'right',
          fontSize: '0.9rem',
          fontWeight: '800',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        {formatApprovalAmount(invoice.amount, invoice.currency)}
      </div>
      <div style={{ textAlign: 'right' }}>
        {next && onLifecycleAction ? (
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => onLifecycleAction(invoice, next.next)}
            style={{
              padding: '0.4rem 0.7rem',
              borderRadius: '10px',
              border: 'none',
              background: invoice.status === 'pending' ? chrome.infoSolid : chrome.disabledBg,
              color: invoice.status === 'pending' ? chrome.infoTextOnSolid : chrome.textSecondary,
              fontSize: '0.7rem',
              fontWeight: 700,
              cursor: actionBusy ? 'wait' : 'pointer',
            }}
          >
            {next.label}
          </button>
        ) : invoice.status === 'paid' ? (
          <span style={{ fontSize: '0.68rem', color: chrome.success, fontWeight: 700 }}>Paid</span>
        ) : null}
        {onReview && (
          <button
            type="button"
            onClick={() => onReview(invoice)}
            style={{
              minHeight: 44,
              padding: '0.5rem',
              borderRadius: 10,
              border: '1px solid var(--ml-color-border-subtle, #ddd)',
              background: 'transparent',
              color: 'inherit',
              cursor: 'pointer',
            }}
          >
            Review approval
          </button>
        )}
      </div>
    </div>
  );
};

export default InvoiceRow;
