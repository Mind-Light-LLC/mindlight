import { MlGlassPanel } from '@components/ui';

import type { PhilExpenseRequestDraftV1 } from '../types';
import { PhilCanvasGoToTabLink } from './PhilCanvasGoToTabLink';
import { PhilArtifactApprovalStrip } from './PhilArtifactApprovalStrip';
import { usePhilArtifactApproval } from '../hooks/usePhilArtifactApproval';

export type PhilCanvasExpenseRequestSummaryProps = {
  draft: PhilExpenseRequestDraftV1;
  nonprofitId?: string | null;
};

export function PhilCanvasExpenseRequestSummary({
  draft,
  nonprofitId,
}: PhilCanvasExpenseRequestSummaryProps) {
  const approval = usePhilArtifactApproval({
    nonprofitId,
    draftKind: 'expenseRequest',
    lifecycleState: draft.lifecycleState,
    expenseDraft: draft,
  });

  if (approval.dismissed) return null;

  const amountLabel =
    typeof draft.amountCents === 'number'
      ? `$${(draft.amountCents / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
      : null;

  return (
    <MlGlassPanel
      variant="panel"
      data-testid="phil-canvas-expense-request"
      style={{ padding: '0.85rem' }}
    >
      <div style={{ display: 'grid', gap: '0.5rem' }}>
        <div
          style={{
            fontSize: '1rem',
            fontWeight: 900,
            color: 'var(--ml-color-text-primary, #111827)',
          }}
        >
          {draft.title}
        </div>
        {amountLabel ? (
          <div
            style={{
              fontSize: '0.85rem',
              color: 'var(--ml-color-text-primary, #4B5563)',
            }}
          >
            {amountLabel}
          </div>
        ) : null}
        {draft.category ? (
          <div
            style={{
              fontSize: '0.78rem',
              color: 'var(--ml-color-text-muted, #64748b)',
            }}
          >
            Category: {draft.category}
          </div>
        ) : null}
        {draft.memo ? (
          <div
            style={{
              fontSize: '0.78rem',
              color: 'var(--ml-color-text-muted, #64748b)',
            }}
          >
            {draft.memo}
          </div>
        ) : null}
        <PhilCanvasGoToTabLink modeKey="financials" label="Open in Financials" />
        <PhilArtifactApprovalStrip
          showApprove={approval.showApprove}
          approveLabel="Submit expense"
          busy={approval.busy}
          error={approval.error}
          onApprove={approval.onApprove}
          onDismiss={approval.onDismiss}
        />
      </div>
    </MlGlassPanel>
  );
}
