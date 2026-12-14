/**
 * Canonical Phil assistant-message artifact keys — aligned with
 * `docs/engineering/PHIL_BUILD_ENVELOPE_CONTRACT.md`.
 */
import type { PhilMessage } from '../types';

/** Typed artifact slots on `PhilMessage` (excludes LAM-only `taskActions` when listed separately). */
export type PhilArtifactKind =
  | 'intakeForm'
  | 'workBuilder'
  | 'campaignDraft'
  | 'programDraft'
  | 'programArtifactDraft'
  | 'vendorArtifactDraft'
  | 'expenseRequestDraft'
  | 'vendorInvoiceDraft'
  | 'goalDraft'
  | 'eventDraft'
  | 'communicationBundle'
  | 'taskPlan'
  | 'approvalPacket'
  | 'activeEntities'
  | 'draftAction'
  | 'draftBundle'
  | 'memoryDocument'
  | 'taskActions'
  | 'uiActions';

/** Keys checked on assistant rows for telemetry, canvas, and evals. */
export const PHIL_ARTIFACT_MESSAGE_KEYS: readonly PhilArtifactKind[] = [
  'intakeForm',
  'workBuilder',
  'campaignDraft',
  'programDraft',
  'programArtifactDraft',
  'vendorArtifactDraft',
  'expenseRequestDraft',
  'vendorInvoiceDraft',
  'goalDraft',
  'eventDraft',
  'communicationBundle',
  'taskPlan',
  'approvalPacket',
  'activeEntities',
  'draftAction',
  'draftBundle',
  'memoryDocument',
  'taskActions',
  'uiActions',
] as const;

function hasArtifactValue(kind: PhilArtifactKind, row: Record<string, unknown>): boolean {
  const v = row[kind];
  if (v === null || v === undefined) return false;
  if (kind === 'activeEntities' || kind === 'uiActions' || kind === 'taskActions') {
    return Array.isArray(v) && v.length > 0;
  }
  if (typeof v === 'object') return true;
  return false;
}

/** Returns present artifact kinds on an assistant message row (stable order). */
export function listPresentArtifactKinds(
  row: PhilMessage | Record<string, unknown> | null | undefined,
): PhilArtifactKind[] {
  if (!row || typeof row !== 'object') return [];
  const rec = row as Record<string, unknown>;
  return PHIL_ARTIFACT_MESSAGE_KEYS.filter((kind) => hasArtifactValue(kind, rec));
}

/** True when any structured artifact or non-empty uiActions is present. */
export function assistantRowHasStructuredArtifacts(
  row: PhilMessage | Record<string, unknown> | null | undefined,
): boolean {
  return listPresentArtifactKinds(row).length > 0;
}
