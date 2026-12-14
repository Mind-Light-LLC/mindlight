import { useCallback, useState } from 'react';
import { assistantActions } from '@api';

import { dispatchDashboardTabNavigation } from '../runtime/philUiActionBus';
import type {
  PhilExpenseRequestDraftV1,
  PhilVendorArtifactDraftV1,
  PhilVendorInvoiceDraftV1,
} from '../types';

export type PhilArtifactApprovalDraftKind =
  'vendorArtifact' | 'expenseRequest' | 'vendorInvoice' | 'programArtifact';

export type UsePhilArtifactApprovalParams = {
  nonprofitId?: string | null;
  draftKind: PhilArtifactApprovalDraftKind;
  lifecycleState?: string;
  vendorDraft?: PhilVendorArtifactDraftV1 | null;
  expenseDraft?: PhilExpenseRequestDraftV1 | null;
  invoiceDraft?: PhilVendorInvoiceDraftV1 | null;
};

/**
 * The `expense_request_create` card a Phil expense draft stages. The draft carries
 * integer cents and so does `expense_requests.amount`, so the amount passes through
 * unchanged (the old path divided by 100 and stored dollars in a cents column). Null
 * when the draft has no positive whole-cent amount: nothing is staged as 0.
 */
export function expenseDraftPayload(
  draft: PhilExpenseRequestDraftV1,
): Record<string, string | number> | null {
  const cents = draft.amountCents;
  if (typeof cents !== 'number' || !Number.isSafeInteger(cents) || cents <= 0) return null;
  const payload: Record<string, string | number> = {
    description: (draft.memo || draft.title).trim(),
    amount_cents: cents,
    category: draft.category || 'other',
  };
  if (draft.vendorName?.trim()) payload.vendor = draft.vendorName.trim();
  return payload;
}

export function usePhilArtifactApproval(params: UsePhilArtifactApprovalParams) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [approved, setApproved] = useState(false);

  const pending =
    !params.lifecycleState ||
    params.lifecycleState === 'draft' ||
    params.lifecycleState === 'pending_approval';

  const onDismiss = useCallback(() => {
    setDismissed(true);
  }, []);

  const onApprove = useCallback(async () => {
    if (!params.nonprofitId) {
      setError('Missing workspace. Refresh and try again.');
      return;
    }
    if (params.draftKind === 'programArtifact') {
      dispatchDashboardTabNavigation('programs', 'Open Programs');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (params.draftKind === 'vendorArtifact' && params.vendorDraft) {
        const d = params.vendorDraft;
        const result = await assistantActions.execute(
          'sid-vendor-add',
          {
            name: d.vendorName,
            vendorType: d.vendorType,
            paymentTerms: d.paymentTerms,
            w9OnFile: d.w9OnFile,
          },
          params.nonprofitId,
        );
        if (!result.success) {
          setError(result.message);
          return;
        }
        setApproved(true);
        window.dispatchEvent(
          new CustomEvent('show-toast', { detail: { message: result.message, type: 'success' } }),
        );
        dispatchDashboardTabNavigation('financials', 'Open Financials');
        return;
      }
      if (params.draftKind === 'expenseRequest' && params.expenseDraft) {
        const payload = expenseDraftPayload(params.expenseDraft);
        if (!payload) {
          setError('This expense has no amount yet. Ask Phil for the amount, then approve.');
          return;
        }
        const result = await assistantActions.execute(
          'expense_request_create',
          payload,
          params.nonprofitId,
        );
        if (!result.success) {
          setError(result.message);
          return;
        }
        setApproved(true);
        window.dispatchEvent(
          new CustomEvent('show-toast', { detail: { message: result.message, type: 'success' } }),
        );
        dispatchDashboardTabNavigation('financials', 'Open Financials');
        return;
      }
      if (params.draftKind === 'vendorInvoice' && params.invoiceDraft) {
        setError(
          'Invoice recording is preview-only — open Financials to log this invoice manually.',
        );
        dispatchDashboardTabNavigation('financials', 'Open Financials');
      }
    } finally {
      setBusy(false);
    }
  }, [params]);

  return {
    busy,
    error,
    dismissed,
    approved,
    pending,
    onDismiss,
    onApprove: pending && !approved ? onApprove : undefined,
    showApprove:
      pending &&
      !approved &&
      (params.draftKind === 'vendorArtifact' || params.draftKind === 'expenseRequest'),
  };
}
