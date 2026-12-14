import type { AssistantActionPayload } from '../assistantActionsTypes';

/**
 * Map `phil_work_items.draft_action` to an executable handler name + payload.
 * Supports canonical `{ actionName, payload, nonprofitId }` and legacy website-import drafts.
 */
export function resolveWorkItemDraftExecution(
  workItemId: string,
  workItem: { draft_action?: unknown; nonprofit_id?: string },
): { actionName: string; payload: AssistantActionPayload; nonprofitId: string } | null {
  const nid = typeof workItem.nonprofit_id === 'string' ? workItem.nonprofit_id : '';
  const draft = workItem.draft_action;
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
    return null;
  }
  const d = draft as Record<string, unknown>;

  if (
    typeof d.actionName === 'string' &&
    d.payload &&
    typeof d.payload === 'object' &&
    !Array.isArray(d.payload)
  ) {
    return {
      actionName: d.actionName,
      payload: { ...(d.payload as AssistantActionPayload) },
      nonprofitId: typeof d.nonprofitId === 'string' ? d.nonprofitId : nid,
    };
  }

  if (d.kind === 'program-create' && d.source === 'website_import_queue') {
    const proposed = d.proposedProgram as Record<string, unknown> | undefined;
    const name = proposed && typeof proposed.name === 'string' ? proposed.name.trim() : '';
    if (!name) return null;
    const siteUrl = typeof d.siteUrl === 'string' ? d.siteUrl.trim() : '';
    const orchestrationRunId = typeof d.orchestrationRunId === 'string' ? d.orchestrationRunId : '';
    const desc =
      proposed && proposed.description != null ? String(proposed.description).trim() : '';
    const legacyKey = `ml_webimp_legacy_${workItemId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)}`;
    return {
      actionName: 'program-create',
      nonprofitId: nid,
      payload: {
        name,
        description: desc || 'Draft from website import — review before creating a program.',
        idempotencyKey: legacyKey.length > 8 ? legacyKey : `ml_webimp_legacy_${workItemId}`,
        status: 'planning',
        websiteImport: {
          siteUrl: siteUrl.slice(0, 2000),
          orchestrationRunId: /^[0-9a-f-]{36}$/i.test(orchestrationRunId)
            ? orchestrationRunId
            : undefined,
          pipeline: 'website_import_orchestration_legacy',
          confidence:
            proposed && typeof proposed.confidence === 'number' ? proposed.confidence : null,
          evidenceSnippet:
            proposed && proposed.evidence != null
              ? String(proposed.evidence).trim().slice(0, 500)
              : null,
          workItemId,
        },
        executeImmediately: true,
      },
    };
  }

  return null;
}
