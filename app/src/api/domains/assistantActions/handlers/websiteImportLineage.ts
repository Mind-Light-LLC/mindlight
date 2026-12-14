import type { AssistantActionPayload } from '../../assistantActionsTypes';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Allowlisted website-import lineage (server-trusted work items + orchestration only). */
export function parseWebsiteImportLineage(
  payload: AssistantActionPayload,
): Record<string, unknown> | null {
  const raw = payload.websiteImport;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const siteUrl = typeof o.siteUrl === 'string' ? o.siteUrl.trim().slice(0, 2000) : '';
  const orchestrationRunId = isUuid(o.orchestrationRunId) ? o.orchestrationRunId : null;
  const workItemId = isUuid(o.workItemId) ? o.workItemId : null;
  const pipeline =
    typeof o.pipeline === 'string' ? o.pipeline.trim().slice(0, 120) : 'website_import';
  const confidence =
    typeof o.confidence === 'number' && Number.isFinite(o.confidence) ? o.confidence : null;
  const evidenceSnippet =
    typeof o.evidenceSnippet === 'string' ? o.evidenceSnippet.trim().slice(0, 500) : null;
  const importReview = o.importReview === 'low_confidence' ? 'low_confidence' : null;

  if (!siteUrl && !orchestrationRunId && !workItemId) return null;

  const lineage: Record<string, unknown> = {
    source: 'website_import',
    pipeline,
  };
  if (siteUrl) lineage.siteUrl = siteUrl;
  if (orchestrationRunId) lineage.orchestrationRunId = orchestrationRunId;
  if (workItemId) lineage.workItemId = workItemId;
  if (confidence !== null) lineage.confidence = confidence;
  if (evidenceSnippet) lineage.evidenceSnippet = evidenceSnippet;
  if (importReview) lineage.importReview = importReview;
  return lineage;
}
