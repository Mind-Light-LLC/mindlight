import { trackEvent } from '@lib/monitoring';
import { listPresentArtifactKinds } from '../../runtime/philArtifactRegistry';
import type { PhilTurnRuntimeMetaV1 } from '../philDashboardRuntimePath';
import type { PhilPromptIntentBucket } from '../../utils/philUserIntentHeuristic';
import { inferPhilPromptIntentBucket } from '../../utils/philUserIntentHeuristic';

export type PhilTurnTelemetryProps = {
  userMessage: string;
  modeKey: string;
  nonprofitId?: string | null;
  assistantRow: Record<string, unknown>;
  /** Shaped tactical `response.runtime` (may include `lamClientValidation`). */
  responseRuntime?: unknown;
  runtimeMeta?: PhilTurnRuntimeMetaV1 | null;
};

function readLamValidationOutcome(runtime: unknown): string | undefined {
  if (!runtime || typeof runtime !== 'object') return undefined;
  const lam = (runtime as Record<string, unknown>).lamClientValidation;
  if (!lam || typeof lam !== 'object') return undefined;
  const outcome = (lam as { outcome?: unknown }).outcome;
  return typeof outcome === 'string' ? outcome : undefined;
}

function nonEmptyArray(v: unknown): boolean {
  return Array.isArray(v) && v.length > 0;
}

/** Privacy-safe turn summary — does not send raw prompt text (length only). */
export function emitPhilTurnTelemetry(props: PhilTurnTelemetryProps): void {
  const intent_bucket: PhilPromptIntentBucket = inferPhilPromptIntentBucket(props.userMessage);
  const row = props.assistantRow;

  const hasTaskActions = nonEmptyArray(row.taskActions);
  const activeEntities = row.activeEntities;
  const hasActiveEntities = Array.isArray(activeEntities) && activeEntities.length > 0;
  const artifact_kinds = listPresentArtifactKinds(props.assistantRow);
  const meta = props.runtimeMeta;

  trackEvent('phil_turn_completed', {
    intent_bucket,
    mode_key: props.modeKey || 'phil',
    nonprofit_id: props.nonprofitId || undefined,
    user_prompt_char_len: props.userMessage.length,
    artifact_kinds,
    runtime_path: meta?.runtime_path,
    runtime_path_reason: meta?.runtime_path_reason,
    has_attachment: meta?.has_attachment ?? false,
    attachment_kinds: meta?.attachment_kinds ?? [],
    has_task_actions: hasTaskActions,
    has_intake: Boolean(row.intakeForm),
    has_work_builder: Boolean(row.workBuilder),
    has_entity_card: Boolean(row.entityCard),
    has_campaign_draft: Boolean(row.campaignDraft),
    has_active_entities: hasActiveEntities,
    has_communication_bundle: Boolean(row.communicationBundle),
    has_task_plan: Boolean(row.taskPlan),
    has_approval_packet: Boolean(row.approvalPacket),
    has_ui_actions: nonEmptyArray(row.uiActions),
    has_draft_action: Boolean(row.draftAction),
    has_program_artifact_draft: Boolean(row.programArtifactDraft),
    has_vendor_artifact_draft: Boolean(row.vendorArtifactDraft),
    has_expense_request_draft: Boolean(row.expenseRequestDraft),
    has_vendor_invoice_draft: Boolean(row.vendorInvoiceDraft),
    lam_validation_outcome: readLamValidationOutcome(props.responseRuntime),
  });
}
