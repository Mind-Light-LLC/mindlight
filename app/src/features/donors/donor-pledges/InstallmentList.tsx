import React, { useState } from 'react';
import DatePicker from '@components/ui/DatePicker';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT, DONORS_ACCENT_SOFT_BG, DONORS_ACCENT_SOFT_BORDER } from '../donorsAccent';
import {
  daysUntil,
  formatDay,
  formatMoney,
  isPartlyReceived,
  isSettled,
  todayIso,
  totalReceivedDefault,
  type InstallmentLike,
} from './pledgeModel';

interface InstallmentListProps {
  installments: InstallmentLike[];
  saving: boolean;
  onRecord: (installmentId: string, amount: number, receivedOn: string) => void;
}

/** What one installment reads as today. Derived, never stored. */
function installmentState(installment: InstallmentLike): { label: string; color: string } {
  if (installment.status === 'written_off') return { label: 'Written off', color: T.muted };
  if (isSettled(installment)) return { label: 'Received', color: T.success };
  if (isPartlyReceived(installment)) return { label: 'Partly received', color: T.warning };
  const days = daysUntil(installment.due_date, todayIso());
  if (days !== null && days < 0) return { label: 'Overdue', color: T.danger };
  return { label: 'Scheduled', color: T.muted };
}

const fieldStyle: React.CSSProperties = {
  width: '7rem',
  padding: '0.3rem 0.45rem',
  borderRadius: '7px',
  border: `1px solid ${T.borderStrong}`,
  background: T.card,
  color: T.ink,
  fontSize: '0.75rem',
  fontWeight: 700,
};

/**
 * Inline "record payment" form for one installment.
 *
 * The field is the TOTAL received against this installment, not the payment
 * being added, because `recordPledgePayment` replaces `received_amount` rather
 * than incrementing it. It therefore defaults to the whole scheduled amount and
 * says what is already recorded when that is not zero. Defaulting to the
 * remaining balance instead would write the remainder over the running total
 * and silently erase the earlier partial payment.
 */
function PaymentForm({
  installment,
  saving,
  onSubmit,
  onCancel,
}: {
  installment: InstallmentLike;
  saving: boolean;
  onSubmit: (amount: number, receivedOn: string) => void;
  onCancel: () => void;
}) {
  const alreadyIn = installment.received_amount ?? 0;
  const [amount, setAmount] = useState(String(totalReceivedDefault(installment)));
  const [receivedOn, setReceivedOn] = useState(todayIso());
  const parsed = Number(amount);
  const ready = Number.isFinite(parsed) && parsed > 0 && !saving;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        flexWrap: 'wrap',
        marginTop: '0.4rem',
      }}
    >
      <label style={{ fontSize: '0.7rem', fontWeight: 700, color: T.muted }}>
        Total received
        <input
          type="number"
          min="0"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-label="Total received on this installment"
          style={{ ...fieldStyle, marginLeft: '0.35rem' }}
        />
      </label>
      <DatePicker value={receivedOn} onChange={setReceivedOn} aria-label="Date received" />
      {alreadyIn > 0 ? (
        <span style={{ fontSize: '0.7rem', fontWeight: 600, color: T.faint }}>
          replaces the {formatMoney(alreadyIn)} already recorded
        </span>
      ) : null}
      <button
        type="button"
        disabled={!ready}
        onClick={() => onSubmit(parsed, receivedOn)}
        style={{
          padding: '0.3rem 0.7rem',
          borderRadius: '999px',
          border: 'none',
          background: DONORS_ACCENT,
          color: ON_ACCENT,
          fontSize: '0.7rem',
          fontWeight: 800,
          cursor: ready ? 'pointer' : 'not-allowed',
          opacity: ready ? 1 : 0.55,
        }}
      >
        {saving ? 'Saving' : 'Save'}
      </button>
      <button
        type="button"
        onClick={onCancel}
        style={{
          padding: '0.3rem 0.5rem',
          borderRadius: '999px',
          border: 'none',
          background: 'transparent',
          color: T.muted,
          fontSize: '0.7rem',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        Cancel
      </button>
    </div>
  );
}

/**
 * The schedule behind an expanded pledge row: one tight line per installment,
 * with the payment form opening in place rather than in a modal.
 */
export function InstallmentList({ installments, saving, onRecord }: InstallmentListProps) {
  const [payingId, setPayingId] = useState('');

  if (installments.length === 0) {
    return (
      <p style={{ margin: '0.5rem 0 0', fontSize: '0.75rem', fontWeight: 600, color: T.faint }}>
        This pledge has no installments recorded.
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: '0.55rem' }}>
      {installments.map((installment, index) => {
        const state = installmentState(installment);
        const id = installment.id ?? '';
        const open = payingId === id && id !== '';
        return (
          <div
            key={id || index}
            style={{
              padding: '0.4rem 0',
              borderTop: index === 0 ? 'none' : `1px solid ${T.borderSubtle}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
              }}
            >
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: T.muted, minWidth: 0 }}>
                <span style={{ color: T.ink, fontWeight: 800 }}>
                  {formatMoney(installment.amount)}
                </span>{' '}
                due {formatDay(installment.due_date)}
                {isPartlyReceived(installment)
                  ? ` · ${formatMoney(installment.received_amount)} in`
                  : ''}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: state.color }}>
                  {state.label}
                </span>
                {!isSettled(installment) && id ? (
                  <button
                    type="button"
                    onClick={() => setPayingId(open ? '' : id)}
                    aria-expanded={open}
                    style={{
                      padding: '0.22rem 0.55rem',
                      borderRadius: '999px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: T.accent,
                      background: DONORS_ACCENT_SOFT_BG,
                      border: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                    }}
                  >
                    Record payment
                  </button>
                ) : null}
              </span>
            </div>
            {open ? (
              <PaymentForm
                installment={installment}
                saving={saving}
                onSubmit={(amount, receivedOn) => {
                  setPayingId('');
                  onRecord(id, amount, receivedOn);
                }}
                onCancel={() => setPayingId('')}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export default InstallmentList;
