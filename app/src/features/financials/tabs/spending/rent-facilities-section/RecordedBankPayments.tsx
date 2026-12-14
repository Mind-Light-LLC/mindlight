import { useState } from 'react';
import { fmtPaymentDollars, type RecurringMatchTransaction } from './helpers';

/**
 * The payments drawer is a preview. Four recorded bank payments fit under the
 * expense; the rest stay on this card behind Show all.
 */
const RECORDED_BANK_PAYMENT_PREVIEW = 4;

const labelStyle = {
  fontSize: '0.7rem',
  fontWeight: 750,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: 'var(--ml-color-text-muted)',
} as const;

const rowStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '0.75rem',
  fontSize: '0.78rem',
  color: 'var(--ml-color-text-primary)',
} as const;

export function RecordedBankPayments({
  payments,
}: {
  payments: readonly RecurringMatchTransaction[];
}) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? payments : payments.slice(0, RECORDED_BANK_PAYMENT_PREVIEW);
  const hidden = payments.length - shown.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
      <span style={labelStyle}>Recorded bank payments</span>
      {shown.map((txn) => (
        <div key={txn.id} style={rowStyle}>
          <span>
            {`${String(txn.transaction_date ?? '').slice(0, 10) || 'Recorded'} · ${txn.vendor_name || txn.description || 'Bank payment'}`}
          </span>
          <b style={{ fontVariantNumeric: 'tabular-nums' }}>
            {fmtPaymentDollars(Math.abs(Number(txn.amount) || 0))}
          </b>
        </div>
      ))}
      {payments.length > RECORDED_BANK_PAYMENT_PREVIEW ? (
        <>
          {hidden > 0 ? (
            <span style={{ fontSize: '0.76rem', color: 'var(--ml-color-text-muted)' }}>
              {`Showing ${RECORDED_BANK_PAYMENT_PREVIEW} of ${payments.length} recorded bank payments`}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setShowAll((open) => !open)}
            style={{
              alignSelf: 'flex-start',
              padding: '0.28rem 0.68rem',
              borderRadius: 999,
              border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
              background: 'var(--ml-color-surface-elevated)',
              color: 'var(--ml-color-text-primary)',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {hidden > 0
              ? 'Show all recorded bank payments'
              : `Show first ${RECORDED_BANK_PAYMENT_PREVIEW} recorded bank payments`}
          </button>
        </>
      ) : null}
    </div>
  );
}
