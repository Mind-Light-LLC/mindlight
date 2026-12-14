import React from 'react';
import type { FinancialTransaction } from '@/types/financials';
import { openPhilExpenseClassify } from '../openPhilExpenseClassify';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';

export type MoneyEventRowActionsProps = {
  txn: FinancialTransaction;
  nonprofitId?: string | null;
  saving: boolean;
  /** Phil can only be asked about a row we can actually name to the Edge. */
  canAskPhil: boolean;
  /** A row that is already matched does not offer Match again. */
  canMatch: boolean;
  matching: boolean;
  onToggleMatch: () => void;
  canSave: boolean;
  saveLabel: string;
  onSave: () => void;
  /** Absent means the surface does not offer removal at all. */
  canDelete: boolean;
  confirmingDelete: boolean;
  onConfirmDelete: () => void;
  onDelete: () => void;
};

/**
 * The row's action cluster, split out of MoneyEventRow so the row stays inside
 * the 300-line band. Pure presentation: every decision (who may delete, whether
 * Phil is reachable, whether a match is possible) is made by the row and passed
 * in as a flag, so this file never has to know about permissions or the Edge.
 */
const MoneyEventRowActions = ({
  txn,
  nonprofitId,
  saving,
  canAskPhil,
  canMatch,
  matching,
  onToggleMatch,
  canSave,
  saveLabel,
  onSave,
  canDelete,
  confirmingDelete,
  onConfirmDelete,
  onDelete,
}: MoneyEventRowActionsProps) => (
  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
    {canAskPhil ? (
      <button
        type="button"
        data-testid="money-event-row-ask-phil"
        onClick={() =>
          openPhilExpenseClassify({
            transactionId: String(txn.id),
            nonprofitId: String(nonprofitId),
            description: txn.description ?? null,
            vendorName: txn.vendor_name ?? null,
          })
        }
        disabled={saving}
        title="Ask Phil which 990 functional class this belongs to"
        style={{
          padding: '0.45rem 0.75rem',
          borderRadius: 8,
          border: '1px solid rgba(20,18,13,0.14)',
          background: 'transparent',
          color: 'var(--ml-color-text-primary, #57534e)',
          fontSize: '0.75rem',
          fontWeight: 700,
          cursor: saving ? 'not-allowed' : 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        Ask Phil
      </button>
    ) : null}
    {canMatch ? (
      <button
        type="button"
        onClick={onToggleMatch}
        disabled={saving}
        style={{
          padding: '0.45rem 0.75rem',
          borderRadius: 8,
          border: '1px solid rgba(34,197,94,0.35)',
          background: matching ? 'rgba(34,197,94,0.12)' : 'transparent',
          color: '#059669',
          fontSize: '0.75rem',
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        Match
      </button>
    ) : null}
    <button
      type="button"
      onClick={onSave}
      disabled={!canSave}
      style={{
        padding: '0.45rem 0.85rem',
        borderRadius: 8,
        border: 'none',
        background: canSave ? FINANCIAL_TAB_ACCENT : FINANCIAL_NEUTRAL_SURFACE.background,
        color: canSave ? '#fff' : 'var(--ml-color-text-muted, #999)',
        fontSize: '0.75rem',
        fontWeight: 700,
        cursor: canSave ? 'pointer' : 'not-allowed',
        whiteSpace: 'nowrap',
      }}
    >
      {saveLabel}
    </button>
    {canDelete ? (
      confirmingDelete ? (
        <button
          type="button"
          onClick={onDelete}
          style={{
            padding: '0.45rem 0.7rem',
            borderRadius: 8,
            border: '1px solid #ef4444',
            background: 'transparent',
            color: 'var(--ml-color-danger, #b91c1c)',
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          Really remove
        </button>
      ) : (
        <button
          type="button"
          onClick={onConfirmDelete}
          aria-label="Remove this manual entry"
          style={{
            padding: '0.45rem 0.7rem',
            borderRadius: 8,
            border: '1px solid rgba(0,0,0,0.12)',
            background: 'transparent',
            color: 'var(--ml-color-text-muted, #888)',
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Remove
        </button>
      )
    ) : null}
  </div>
);

export default MoneyEventRowActions;
