/**
 * Merge envelope-tier tactical fields onto the assistant `PhilMessage` row.
 * Shaped responses (`mapPhilEnvelopeToTacticalShape`, `shapePhilTacticalResponse`)
 * expose these on `response`; `response.data` may duplicate legacy top-level fields.
 */
import { parsePhilTurnPresentation } from '../../runtime/parsePhilTurnPresentation';

export type TacticalArtifactPickSource = {
  response: Record<string, unknown>;
  data: Record<string, unknown>;
  envelope?: { artifacts?: Record<string, unknown>; presentation?: unknown };
};

function firstDefined<T>(...candidates: unknown[]): T | null | undefined {
  for (const c of candidates) {
    if (c !== undefined && c !== null) return c as T;
  }
  return undefined;
}

export function pickDraftActionFromArtifacts(source: TacticalArtifactPickSource): unknown {
  const envDraft = source.envelope?.artifacts?.draftAction;
  return firstDefined(envDraft, source.response.draftAction, source.data.draftAction);
}

export function pickPresentationFromTacticalResponse(source: TacticalArtifactPickSource) {
  return (
    parsePhilTurnPresentation(source.response.presentation) ??
    parsePhilTurnPresentation(source.data.presentation) ??
    parsePhilTurnPresentation(source.envelope?.presentation)
  );
}

export function pickTacticalArtifactsForMessage(source: TacticalArtifactPickSource) {
  const { response, data } = source;
  const art = source.envelope?.artifacts;
  const activeRaw = firstDefined<unknown[]>(
    art?.activeEntities,
    response.activeEntities,
    data.activeEntities,
  );
  const activeEntities = Array.isArray(activeRaw) ? activeRaw : [];

  return {
    activeEntities,
    campaignDraft:
      firstDefined(art?.campaignDraft, response.campaignDraft, data.campaignDraft) ?? null,
    communicationBundle:
      firstDefined(
        art?.communicationBundle,
        response.communicationBundle,
        data.communicationBundle,
      ) ?? null,
    taskPlan: firstDefined(art?.taskPlan, response.taskPlan, data.taskPlan) ?? null,
    approvalPacket:
      firstDefined(art?.approvalPacket, response.approvalPacket, data.approvalPacket) ?? null,
    eventDraft: firstDefined(art?.eventDraft, response.eventDraft, data.eventDraft) ?? null,
    programDraft: firstDefined(art?.programDraft, response.programDraft, data.programDraft) ?? null,
    programArtifactDraft:
      firstDefined(
        art?.programArtifactDraft,
        response.programArtifactDraft,
        data.programArtifactDraft,
      ) ?? null,
    vendorArtifactDraft:
      firstDefined(
        art?.vendorArtifactDraft,
        response.vendorArtifactDraft,
        data.vendorArtifactDraft,
      ) ?? null,
    expenseRequestDraft:
      firstDefined(
        art?.expenseRequestDraft,
        response.expenseRequestDraft,
        data.expenseRequestDraft,
      ) ?? null,
    vendorInvoiceDraft:
      firstDefined(art?.vendorInvoiceDraft, response.vendorInvoiceDraft, data.vendorInvoiceDraft) ??
      null,
    draftAction: pickDraftActionFromArtifacts(source) ?? null,
  };
}
