import { MlGlassPanel } from '@components/ui';

import type { PhilVendorInvoiceDraftV1 } from '../types';
import { PhilCanvasGoToTabLink } from './PhilCanvasGoToTabLink';
import { PhilArtifactApprovalStrip } from './PhilArtifactApprovalStrip';
import { usePhilArtifactApproval } from '../hooks/usePhilArtifactApproval';

export type PhilCanvasVendorInvoiceSummaryProps = {
  draft: PhilVendorInvoiceDraftV1;
  nonprofitId?: string | null;
};

export function PhilCanvasVendorInvoiceSummary({
  draft,
  nonprofitId,
}: PhilCanvasVendorInvoiceSummaryProps) {
  const approval = usePhilArtifactApproval({
    nonprofitId,
    draftKind: 'vendorInvoice',
    lifecycleState: draft.lifecycleState,
    invoiceDraft: draft,
  });

  if (approval.dismissed) return null;

  const amountLabel =
    typeof draft.amountCents === 'number'
      ? `$${(draft.amountCents / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
      : null;

  return (
    <MlGlassPanel
      variant="panel"
      data-testid="phil-canvas-vendor-invoice"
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
        <div
          style={{
            fontSize: '0.85rem',
            color: 'var(--ml-color-text-primary, #4B5563)',
          }}
        >
          {draft.vendorName}
          {draft.invoiceNumber ? ` · ${draft.invoiceNumber}` : ''}
          {amountLabel ? ` · ${amountLabel}` : ''}
        </div>
        {draft.dueDate ? (
          <div
            style={{
              fontSize: '0.78rem',
              color: 'var(--ml-color-text-muted, #64748b)',
            }}
          >
            Due: {draft.dueDate}
          </div>
        ) : null}
        <PhilCanvasGoToTabLink modeKey="financials" label="Open in Financials" />
        <PhilArtifactApprovalStrip
          showApprove={false}
          busy={approval.busy}
          error={approval.error}
          onDismiss={approval.onDismiss}
        />
      </div>
    </MlGlassPanel>
  );
}
