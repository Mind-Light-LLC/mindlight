import { isPhilContextStripEnabled } from '../../runtime/philFeatureFlags';
import { readPhilTurnReceipt } from '../../runtime/philTurnReceipt';
import type { PhilMessage } from '../../types';
import type { PhilSendMessageRow } from './types';

export type PhilTurnMeta = {
  memoryCount?: number;
  responseKind?: string;
  correlationId?: string;
  researchTraceCount?: number;
};

export function buildPhilTurnMetaFromDataMeta(
  dataMeta: Record<string, unknown> | null,
  researchTraceLen: number,
): PhilTurnMeta | null {
  if (!isPhilContextStripEnabled() || !dataMeta) return null;
  const meta: PhilTurnMeta = {};
  if (typeof dataMeta.memoryCount === 'number' && Number.isFinite(dataMeta.memoryCount)) {
    meta.memoryCount = dataMeta.memoryCount;
  }
  if (typeof dataMeta.responseKind === 'string') {
    meta.responseKind = dataMeta.responseKind;
  }
  if (typeof dataMeta.correlationId === 'string') {
    meta.correlationId = dataMeta.correlationId;
  }
  meta.researchTraceCount = researchTraceLen;
  const hasAny =
    meta.memoryCount !== undefined ||
    meta.responseKind ||
    meta.correlationId ||
    meta.researchTraceCount !== undefined;
  return hasAny ? meta : null;
}

export function spreadPhilTurnMetaFields(meta: PhilTurnMeta | null): Record<string, unknown> {
  if (!meta) return {};
  const hasAny =
    meta.memoryCount !== undefined ||
    meta.responseKind ||
    meta.correlationId ||
    meta.researchTraceCount !== undefined;
  if (!hasAny) return {};
  return { philTurnMeta: meta };
}

/**
 * The turn receipt (tools offered and called, records each read fed the model,
 * the specialist handback) rides the envelope `meta`, alongside backup-model
 * provenance from `response.turnDelivery` or `meta`.
 */
export function spreadTurnReceiptField(
  dataMeta: Record<string, unknown> | null,
  response?: Record<string, unknown> | null,
): Record<string, unknown> {
  const turnReceipt = readPhilTurnReceipt(dataMeta);
  const delivery =
    response && typeof response.turnDelivery === 'object' && response.turnDelivery !== null
      ? (response.turnDelivery as Record<string, unknown>)
      : null;
  const answeredByBackup =
    delivery?.answeredByBackup === true ||
    dataMeta?.answeredByBackup === true ||
    dataMeta?.fallback === true ||
    dataMeta?.backend === 'cold_wake_fallback';
  return {
    ...(turnReceipt ? { turnReceipt } : {}),
    ...(answeredByBackup ? { answeredByBackupModel: true } : {}),
  };
}

export function bumpTabSignalForWorkItemDraft(
  bumpTabSignal: ((modeKey: string, delta?: number) => void) | undefined,
  draftAction: unknown,
): void {
  if (
    !bumpTabSignal ||
    !draftAction ||
    typeof draftAction !== 'object' ||
    Array.isArray(draftAction)
  ) {
    return;
  }
  const kind = (draftAction as { kind?: unknown }).kind;
  if (kind === 'phil_work_item_draft') {
    bumpTabSignal('phil', 1);
  }
}

/**
 * Bump the map tab signal when an orchestration run produces program drafts.
 * Called from finalizeSuccessfulPhilTurn after toolTrace is parsed.
 */
export function bumpMapSignalForOrchestrationDrafts(
  bumpTabSignal: ((modeKey: string, delta?: number) => void) | undefined,
  toolTrace: unknown,
): void {
  if (!bumpTabSignal || !Array.isArray(toolTrace)) return;
  for (const row of toolTrace) {
    if (
      row &&
      typeof row === 'object' &&
      (row as { name?: unknown }).name === 'start_orchestration' &&
      (row as { ok?: unknown }).ok === true
    ) {
      const capsule = (row as { resultCapsule?: unknown }).resultCapsule;
      if (
        capsule &&
        typeof capsule === 'object' &&
        !Array.isArray(capsule) &&
        typeof (capsule as { workItemCount?: unknown }).workItemCount === 'number' &&
        (capsule as { workItemCount: number }).workItemCount > 0
      ) {
        bumpTabSignal('map', 1);
        break;
      }
    }
  }
}

export function spreadRetainedStreamFields(
  provisionalStreamRow: PhilMessage | undefined,
): Record<string, unknown> {
  const retainedThinkingLog = Array.isArray(provisionalStreamRow?.liveToolSteps)
    ? provisionalStreamRow.liveToolSteps
    : undefined;
  const retainedActivityTrail = provisionalStreamRow?.liveActivity?.entries;
  const rawStreamAck = provisionalStreamRow?.ackText;
  const retainedAckText =
    typeof rawStreamAck === 'string' && rawStreamAck.trim().length > 0
      ? rawStreamAck.trim()
      : undefined;
  return {
    ...(retainedThinkingLog && retainedThinkingLog.length > 0
      ? { thinkingLog: retainedThinkingLog }
      : {}),
    ...(retainedActivityTrail && retainedActivityTrail.length > 0
      ? { activityTrail: retainedActivityTrail }
      : {}),
    ...(retainedAckText ? { ackText: retainedAckText } : {}),
  };
}

export function buildFinalizedThreadRows({
  replaceStreamingJobId,
  messagesSnapshot,
  updatedMessages,
  assistantPayload,
}: {
  replaceStreamingJobId: string | null;
  messagesSnapshot: PhilMessage[] | null;
  updatedMessages: PhilSendMessageRow[];
  assistantPayload: PhilSendMessageRow;
}): PhilSendMessageRow[] {
  const snapshotForReplace =
    replaceStreamingJobId && messagesSnapshot && messagesSnapshot.length > 0
      ? messagesSnapshot
      : updatedMessages;

  let finalMessages: PhilSendMessageRow[];
  if (replaceStreamingJobId) {
    const idx = snapshotForReplace.findIndex(
      (m) => (m as PhilMessage).streamingJobId === replaceStreamingJobId,
    );
    finalMessages =
      idx >= 0
        ? [
            ...snapshotForReplace.slice(0, idx),
            assistantPayload,
            ...snapshotForReplace.slice(idx + 1),
          ]
        : [...updatedMessages, assistantPayload];
  } else {
    finalMessages = [...updatedMessages, assistantPayload];
  }

  if (messagesSnapshot && messagesSnapshot.length > 0) {
    let snapshotReaction: string | null = null;
    for (let i = messagesSnapshot.length - 1; i >= 0; i -= 1) {
      if (messagesSnapshot[i]?.role === 'user') {
        const emoji = messagesSnapshot[i]?.reactionEmoji;
        snapshotReaction =
          typeof emoji === 'string' && emoji.trim().length > 0 ? emoji.trim() : null;
        break;
      }
    }
    if (snapshotReaction) {
      for (let i = finalMessages.length - 1; i >= 0; i -= 1) {
        if (finalMessages[i]?.role === 'user') {
          if (!finalMessages[i].reactionEmoji) {
            finalMessages = [...finalMessages];
            finalMessages[i] = { ...finalMessages[i], reactionEmoji: snapshotReaction };
          }
          break;
        }
      }
    }
  }

  return finalMessages;
}
