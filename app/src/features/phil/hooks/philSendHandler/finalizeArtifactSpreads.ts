import { buildEntityCardFromPhilWorkOutput } from '../philEntityCardFromEventDraft';
import type { pickTacticalArtifactsForMessage } from './pickTacticalArtifactsForMessage';

type TacticalArtifacts = ReturnType<typeof pickTacticalArtifactsForMessage>;

function isVersionedObject(value: unknown, version: number): boolean {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (value as { version?: unknown }).version === version
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function nonEmptyArray(value: unknown): unknown[] | null {
  return Array.isArray(value) && value.length > 0 ? value : null;
}

export interface FinalizeArtifactSpreadsInput {
  response: Record<string, unknown>;
  data: Record<string, unknown> | null;
  tacticalArtifacts: TacticalArtifacts;
  draftBundle: unknown;
  presentation: unknown;
}

export interface FinalizeArtifactSpreadsResult {
  entityCard: unknown;
  typewriterArtifactsGuard: {
    taskActions: unknown;
    intakeForm: unknown;
    workBuilder: unknown;
    campaignDraft: unknown;
    communicationBundle: unknown;
    taskPlan: unknown;
    approvalPacket: unknown;
    draftBundle: unknown;
  };
  artifactSpreads: Record<string, unknown>;
}

/**
 * Resolve versioned tactical/v3 artifact spreads and the typewriter guard for a
 * finalized assistant message row. Pure and v1/v2-safe (additive fields only
 * spread when present).
 */
export function buildFinalizeArtifactSpreads(
  input: FinalizeArtifactSpreadsInput,
): FinalizeArtifactSpreadsResult {
  const { response, data, tacticalArtifacts, draftBundle, presentation } = input;

  const eventDraftPayload =
    tacticalArtifacts.eventDraft ?? response.eventDraft ?? data?.eventDraft ?? null;
  const programDraftPayload =
    tacticalArtifacts.programDraft ?? response.programDraft ?? data?.programDraft ?? null;
  const intakeFormPayload = response.intakeForm ?? data?.intakeForm;
  const workBuilderPayload = response.workBuilder ?? data?.workBuilder;
  const programArtifactDraftPayload =
    tacticalArtifacts.programArtifactDraft ??
    response.programArtifactDraft ??
    data?.programArtifactDraft;
  const vendorArtifactDraftPayload =
    tacticalArtifacts.vendorArtifactDraft ??
    response.vendorArtifactDraft ??
    data?.vendorArtifactDraft;
  const expenseRequestDraftPayload =
    tacticalArtifacts.expenseRequestDraft ??
    response.expenseRequestDraft ??
    data?.expenseRequestDraft;
  const vendorInvoiceDraftPayload =
    tacticalArtifacts.vendorInvoiceDraft ?? response.vendorInvoiceDraft ?? data?.vendorInvoiceDraft;

  const entityCard = buildEntityCardFromPhilWorkOutput({
    eventDraft: eventDraftPayload,
    programDraft: programDraftPayload,
  });

  const validIntakeForm = isVersionedObject(intakeFormPayload, 1) ? intakeFormPayload : undefined;
  const validWorkBuilder = isVersionedObject(workBuilderPayload, 2)
    ? workBuilderPayload
    : undefined;

  const typewriterArtifactsGuard = {
    taskActions: response.taskActions ?? data?.taskActions ?? null,
    intakeForm: validIntakeForm,
    workBuilder: validWorkBuilder,
    campaignDraft: tacticalArtifacts.campaignDraft,
    communicationBundle: tacticalArtifacts.communicationBundle,
    taskPlan: tacticalArtifacts.taskPlan,
    approvalPacket: tacticalArtifacts.approvalPacket,
    draftBundle,
  };

  const cards = nonEmptyArray(response.cards);
  const clarifyQuestions = nonEmptyArray(response.clarifyQuestions);
  const blocks = nonEmptyArray(response.blocks);
  const creationDraft = isPlainObject(response.creationDraft) ? response.creationDraft : null;

  const artifactSpreads: Record<string, unknown> = {
    ...(isVersionedObject(programArtifactDraftPayload, 1)
      ? { programArtifactDraft: programArtifactDraftPayload }
      : {}),
    ...(isVersionedObject(vendorArtifactDraftPayload, 1)
      ? { vendorArtifactDraft: vendorArtifactDraftPayload }
      : {}),
    ...(isVersionedObject(expenseRequestDraftPayload, 1)
      ? { expenseRequestDraft: expenseRequestDraftPayload }
      : {}),
    ...(isVersionedObject(vendorInvoiceDraftPayload, 1)
      ? { vendorInvoiceDraft: vendorInvoiceDraftPayload }
      : {}),
    ...(validIntakeForm ? { intakeForm: validIntakeForm } : {}),
    ...(validWorkBuilder ? { workBuilder: validWorkBuilder } : {}),
    ...(presentation ? { presentation } : {}),
    ...(draftBundle ? { draftBundle } : {}),
    ...(cards ? { cards } : {}),
    ...(clarifyQuestions ? { clarifyQuestions } : {}),
    ...(blocks ? { blocks } : {}),
    ...(creationDraft ? { creationDraft } : {}),
    ...(typeof response.actionType === 'string'
      ? { actionType: response.actionType, cardData: response.cardData ?? null }
      : {}),
  };

  return { entityCard, typewriterArtifactsGuard, artifactSpreads };
}
