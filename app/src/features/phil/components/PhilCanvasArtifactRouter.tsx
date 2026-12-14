import type {
  PhilExpenseRequestDraftV1,
  PhilProgramArtifactDraftV1,
  PhilVendorArtifactDraftV1,
  PhilVendorInvoiceDraftV1,
} from '../types';
import { PhilCanvasExpenseRequestSummary } from './PhilCanvasExpenseRequestSummary';
import { PhilCanvasProgramArtifactSummary } from './PhilCanvasProgramArtifactSummary';
import { PhilCanvasVendorArtifactSummary } from './PhilCanvasVendorArtifactSummary';
import { PhilCanvasVendorInvoiceSummary } from './PhilCanvasVendorInvoiceSummary';

export type PhilCanvasArtifactRouterProps = {
  nonprofitId?: string | null;
  programArtifactDraft?: PhilProgramArtifactDraftV1 | null;
  vendorArtifactDraft?: PhilVendorArtifactDraftV1 | null;
  expenseRequestDraft?: PhilExpenseRequestDraftV1 | null;
  vendorInvoiceDraft?: PhilVendorInvoiceDraftV1 | null;
};

/** Routes typed Phil drafts to the correct canvas summary card. */
export function PhilCanvasArtifactRouter({
  nonprofitId,
  programArtifactDraft = null,
  vendorArtifactDraft = null,
  expenseRequestDraft = null,
  vendorInvoiceDraft = null,
}: PhilCanvasArtifactRouterProps) {
  return (
    <>
      {programArtifactDraft ? (
        <PhilCanvasProgramArtifactSummary draft={programArtifactDraft} nonprofitId={nonprofitId} />
      ) : null}
      {vendorArtifactDraft ? (
        <PhilCanvasVendorArtifactSummary draft={vendorArtifactDraft} nonprofitId={nonprofitId} />
      ) : null}
      {expenseRequestDraft ? (
        <PhilCanvasExpenseRequestSummary draft={expenseRequestDraft} nonprofitId={nonprofitId} />
      ) : null}
      {vendorInvoiceDraft ? (
        <PhilCanvasVendorInvoiceSummary draft={vendorInvoiceDraft} nonprofitId={nonprofitId} />
      ) : null}
    </>
  );
}
