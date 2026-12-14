import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Clock, Link2, Pencil, Trash2 } from 'lucide-react';
import { colors } from '@styles/tokens';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import { basisLabel } from './allocationBasisModel';
import { RecordedBankPayments } from './RecordedBankPayments';
import {
  categoryConfig,
  currentCyclePayment,
  fmtCents,
  fmtPaymentDollars,
  frequencyLabel,
  getDaysUntilDue,
  ordinal,
  parseRecurringMetadata,
  splitExpenseDisplayName,
  type RecurringExpenseRecord,
  type RecurringMatchTransaction,
} from './helpers';

export interface ExpenseCardProps {
  expense: RecurringExpenseRecord;
  matchedPayments?: readonly RecurringMatchTransaction[];
  candidatePayments?: readonly RecurringMatchTransaction[];
  onEdit?: (expense: RecurringExpenseRecord) => void;
  onDelete: (id: string) => void;
  onMatchPayment?: (expenseId: string, transactionId: string) => void | Promise<void>;
  matchingId?: string | null;
  asOf?: Date;
}

const dotStyle = {
  width: 3,
  height: 3,
  borderRadius: '50%',
  background: 'var(--ml-color-text-muted)',
  opacity: 0.45,
} as const;

export const ExpenseCard = ({
  expense,
  matchedPayments = [],
  candidatePayments = [],
  onEdit,
  onDelete,
  onMatchPayment,
  matchingId = null,
  asOf,
}: ExpenseCardProps) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const cat = categoryConfig(expense.category);
  const daysUntilDue = getDaysUntilDue(expense.due_day, asOf);
  const paidCycle = currentCyclePayment(expense, matchedPayments, asOf);
  const isUrgent = !paidCycle && daysUntilDue <= 5;
  const meta = parseRecurringMetadata(expense);
  const { cleanName, glTag } = splitExpenseDisplayName(expense.name);

  return (
    <motion.div
      whileHover={{ y: -1 }}
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: isUrgent
          ? '1px solid rgba(239,68,68,0.18)'
          : '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
        borderRadius: 20,
        padding: '1.1rem 1.25rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.9rem',
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 13,
            background: 'var(--ml-color-surface-muted, rgba(0,0,0,0.04))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.2rem',
            flexShrink: 0,
          }}
        >
          {cat.emoji}
        </div>

        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.92rem',
                fontWeight: 750,
                color: 'var(--ml-color-text-primary)',
              }}
            >
              {cleanName}
            </span>
            {meta.provider ? (
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.16rem 0.52rem',
                  borderRadius: 999,
                  background: `color-mix(in srgb, ${FINANCIAL_TAB_ACCENT} 12%, transparent)`,
                  color: FINANCIAL_TAB_ACCENT,
                }}
              >
                {meta.provider}
              </span>
            ) : null}
            {glTag ? (
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 600,
                  padding: '0.14rem 0.45rem',
                  borderRadius: 999,
                  background: 'var(--ml-color-surface-muted, rgba(0,0,0,0.05))',
                  color: 'var(--ml-color-text-muted)',
                }}
              >
                {glTag}
              </span>
            ) : null}
          </div>

          <div
            style={{
              marginTop: '0.24rem',
              fontSize: '0.75rem',
              color: 'var(--ml-color-text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              flexWrap: 'wrap',
            }}
          >
            <span>{cat.label}</span>
            <span style={dotStyle} />
            <span>{frequencyLabel(expense.frequency)}</span>
            {expense.due_day ? (
              <>
                <span style={dotStyle} />
                <span>{`Due ${ordinal(expense.due_day)}`}</span>
              </>
            ) : null}
            {expense.allocation_basis ? (
              <>
                <span style={dotStyle} />
                <span>{basisLabel(expense.allocation_basis)}</span>
              </>
            ) : null}
            {meta.quote ? (
              <>
                <span style={dotStyle} />
                <span>{`Quote: ${meta.quote}`}</span>
              </>
            ) : null}
          </div>
        </div>

        <div style={{ textAlign: 'right', marginLeft: 'auto' }}>
          <div
            style={{
              fontSize: '1.08rem',
              fontWeight: 800,
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--ml-color-text-primary)',
            }}
          >
            {fmtCents(expense.amount)}
          </div>
          <div
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              marginTop: '0.18rem',
              color: paidCycle
                ? FINANCIAL_TAB_ACCENT
                : isUrgent
                  ? 'var(--ml-color-danger)'
                  : 'var(--ml-color-text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              justifyContent: 'flex-end',
            }}
          >
            {paidCycle ? (
              <>
                <CheckCircle2 size={12} />
                {paidCycle.label}
              </>
            ) : (
              <>
                {isUrgent ? <AlertCircle size={11} /> : <Clock size={11} />}
                {daysUntilDue === 0 ? 'Due today' : `Due in ${daysUntilDue} days`}
              </>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          {onMatchPayment ? (
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              style={{
                padding: '0.38rem 0.68rem',
                borderRadius: 10,
                border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
                background: 'var(--ml-color-surface-elevated)',
                color: 'var(--ml-color-text-primary)',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <Link2 size={12} />
              {matchedPayments.length > 0
                ? `Payments (${matchedPayments.length})`
                : 'Record bank payment'}
            </button>
          ) : null}
          {onEdit ? (
            <button
              type="button"
              onClick={() => onEdit(expense)}
              aria-label={`Edit ${cleanName}`}
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
                background: FINANCIAL_NEUTRAL_SURFACE.background,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--text-secondary)',
              }}
            >
              <Pencil size={13} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onDelete(expense.id)}
            aria-label={`Delete ${cleanName}`}
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              border: 'none',
              background: 'rgba(239,68,68,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <Trash2 size={13} color={colors.error} />
          </button>
        </div>
      </div>

      {drawerOpen ? (
        <div
          style={{
            borderTop: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
            paddingTop: '0.75rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
          }}
        >
          {matchedPayments.length > 0 ? <RecordedBankPayments payments={matchedPayments} /> : null}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 750,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--ml-color-text-muted)',
              }}
            >
              Match outgoing bank charge
            </span>
            {candidatePayments.length === 0 ? (
              <span style={{ fontSize: '0.76rem', color: 'var(--ml-color-text-muted)' }}>
                No unmatched outgoing bank charges available.
              </span>
            ) : (
              candidatePayments.map((txn) => {
                const isSaving = matchingId === txn.id;
                return (
                  <div
                    key={txn.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.42rem 0.6rem',
                      borderRadius: 10,
                      background: 'var(--ml-color-surface-muted, rgba(0,0,0,0.03))',
                      fontSize: '0.78rem',
                    }}
                  >
                    <span style={{ color: 'var(--ml-color-text-primary)' }}>
                      {`${String(txn.transaction_date ?? '').slice(0, 10)} · ${txn.vendor_name || txn.description || 'Bank charge'} · ${fmtPaymentDollars(Math.abs(Number(txn.amount) || 0))}`}
                    </span>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void onMatchPayment?.(expense.id, txn.id)}
                      style={{
                        padding: '0.28rem 0.68rem',
                        borderRadius: 999,
                        border: 'none',
                        background: FINANCIAL_TAB_ACCENT,
                        color: 'var(--text-inverse)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: isSaving ? 'wait' : 'pointer',
                      }}
                    >
                      {isSaving ? 'Linking...' : 'Match payment'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </motion.div>
  );
};
