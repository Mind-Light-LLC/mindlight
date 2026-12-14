import { MlGlassPanel } from '@components/ui';

import type { PhilVendorArtifactDraftV1 } from '../types';
import { PhilCanvasGoToTabLink } from './PhilCanvasGoToTabLink';
import { PhilArtifactApprovalStrip } from './PhilArtifactApprovalStrip';
import { usePhilArtifactApproval } from '../hooks/usePhilArtifactApproval';

export type PhilCanvasVendorArtifactSummaryProps = {
  draft: PhilVendorArtifactDraftV1;
  nonprofitId?: string | null;
};

export function PhilCanvasVendorArtifactSummary({
  draft,
  nonprofitId,
}: PhilCanvasVendorArtifactSummaryProps) {
  const approval = usePhilArtifactApproval({
    nonprofitId,
    draftKind: 'vendorArtifact',
    lifecycleState: draft.lifecycleState,
    vendorDraft: draft,
  });

  if (approval.dismissed) return null;

  return (
    <MlGlassPanel
      variant="panel"
      data-testid="phil-canvas-vendor-artifact"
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
          <strong>{draft.vendorName}</strong>
          {draft.vendorType ? ` · ${draft.vendorType}` : ''}
          {draft.paymentTerms ? ` · ${draft.paymentTerms}` : ''}
        </div>
        {draft.w9OnFile === false ? (
          <div
            style={{
              fontSize: '0.75rem',
              color: 'var(--ml-color-danger-ink, #b45309)',
              fontWeight: 600,
            }}
          >
            W-9 not on file yet
          </div>
        ) : null}
        <PhilCanvasGoToTabLink modeKey="financials" label="Open in Financials" />
        <PhilArtifactApprovalStrip
          showApprove={approval.showApprove}
          approveLabel="Add vendor"
          busy={approval.busy}
          error={approval.error}
          onApprove={approval.onApprove}
          onDismiss={approval.onDismiss}
        />
      </div>
    </MlGlassPanel>
  );
}
