import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';
import { financialsApi, grantsApi } from '@api';
import type { FinancialTransaction } from '@/types/financials';
import { assertRestrictedAttribution } from '../../../utils/restrictedAttributionGuard';
import type { FundTypeOption } from './helpers';
import type { ExpenseRequestOption, InvoiceOption } from './MatchTargetPanel';
import type { MatchTarget } from './matchModel';

export interface MoneyEventActionsInput {
  nonprofitId: string | undefined | null;
  localTxns: FinancialTransaction[];
  setLocalTxns: Dispatch<SetStateAction<FinancialTransaction[]>>;
  /** A successful match retires its invoice or request from the options without a refetch. */
  setInvoices: Dispatch<SetStateAction<InvoiceOption[]>>;
  setExpenseRequests: Dispatch<SetStateAction<ExpenseRequestOption[]>>;
  onUpdated?: () => void;
}

/**
 * The three writes a money event row can make (delete, match, save its
 * attribution), each updating the inbox's local rows on success. Lifted out
 * of `MoneyEventInbox` in D1.4c so the inbox stays under the modularity
 * target once it carries the shared list header and pager; the bodies are
 * verbatim.
 */
export function useMoneyEventActions({
  nonprofitId,
  localTxns,
  setLocalTxns,
  setInvoices,
  setExpenseRequests,
  onUpdated,
}: MoneyEventActionsInput) {
  const [savingId, setSavingId] = useState<string | null>(null);

  const handleDelete = useCallback(
    async (transactionId: string) => {
      setSavingId(transactionId);
      try {
        const { error } = await financialsApi.deleteTransaction(transactionId);
        if (error) throw new Error(error.message);
        setLocalTxns((prev) => prev.filter((t) => t.id !== transactionId));
        onUpdated?.();
      } finally {
        setSavingId(null);
      }
    },
    [onUpdated, setLocalTxns],
  );

  const handleMatch = useCallback(
    async (transactionId: string, target: MatchTarget) => {
      setSavingId(transactionId);
      try {
        const { error } = await financialsApi.matchTransaction(transactionId, target);
        if (error) throw new Error(error.message || 'Match failed');
        const matchedAt = new Date().toISOString();
        setLocalTxns((prev) =>
          prev.map((t) =>
            t.id === transactionId
              ? {
                  ...t,
                  match_kind: target.kind,
                  matched_vendor_invoice_id:
                    target.kind === 'vendor_invoice' ? target.vendor_invoice_id : null,
                  matched_recurring_expense_id:
                    target.kind === 'recurring_expense' ? target.recurring_expense_id : null,
                  matched_payroll_period_start:
                    target.kind === 'payroll_period' ? target.period_start : null,
                  matched_payroll_period_end:
                    target.kind === 'payroll_period' ? target.period_end : null,
                  matched_expense_request_id:
                    target.kind === 'expense_request' ? target.expense_request_id : null,
                  matched_at: matchedAt,
                }
              : t,
          ),
        );
        if (target.kind === 'vendor_invoice') {
          setInvoices((prev) => prev.filter((i) => i.id !== target.vendor_invoice_id));
        }
        if (target.kind === 'expense_request') {
          setExpenseRequests((prev) => prev.filter((r) => r.id !== target.expense_request_id));
        }
        onUpdated?.();
      } finally {
        setSavingId(null);
      }
    },
    [onUpdated, setInvoices, setExpenseRequests, setLocalTxns],
  );

  const handleSave = useCallback(
    async (input: {
      transactionId: string;
      program_id: string;
      program_area: string | null;
      category: string;
      fund_type: FundTypeOption;
      overrideReason?: string;
    }) => {
      setSavingId(input.transactionId);
      try {
        const txn = localTxns.find((t) => t.id === input.transactionId);
        const grantId =
          txn && 'grant_id' in txn && txn.grant_id != null ? String(txn.grant_id) : null;

        let grantProgramId: string | null = null;
        if (grantId && nonprofitId) {
          try {
            const { data: apps } = await grantsApi.listApplications(nonprofitId);
            const app = Array.isArray(apps)
              ? apps.find((a: { id?: string }) => String(a.id) === grantId)
              : null;
            if (app && typeof app === 'object' && 'program_id' in app) {
              grantProgramId = app.program_id != null ? String(app.program_id) : null;
            }
          } catch {
            grantProgramId = null;
          }
        }

        const guard = assertRestrictedAttribution({
          grantId,
          programId: input.program_id,
          grantProgramId,
          overrideReason: input.overrideReason,
          overrideBy: input.overrideReason ? 'workspace-user' : null,
        });
        if (!guard.ok) {
          throw new Error('message' in guard ? guard.message : 'Restricted attribution blocked');
        }

        if (input.overrideReason) {
          console.info('[attribution-override]', {
            transactionId: input.transactionId,
            grantId,
            programId: input.program_id,
            reason: input.overrideReason,
          });
        }
        const { error } = await financialsApi.updateTransaction(input.transactionId, {
          program_id: input.program_id,
          program_area: input.program_area,
          category: input.category,
          fund_type: input.fund_type,
        });
        if (error) throw error;
        setLocalTxns((prev) =>
          prev.map((t) =>
            t.id === input.transactionId
              ? {
                  ...t,
                  program_id: input.program_id,
                  program_area: input.program_area,
                  category: input.category,
                  fund_type: input.fund_type,
                }
              : t,
          ),
        );
        onUpdated?.();
      } catch (err) {
        console.error('Failed to update transaction attribution:', err);
        throw err;
      } finally {
        setSavingId(null);
      }
    },
    [localTxns, nonprofitId, onUpdated, setLocalTxns],
  );

  return { savingId, handleDelete, handleMatch, handleSave };
}
