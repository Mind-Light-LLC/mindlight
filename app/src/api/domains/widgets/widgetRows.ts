import type { Json } from '@/types/supabase';
import type { WidgetDescriptorV1 } from '@lib/widgetDescriptorV1';
import { isWidgetKind, isWidgetLevel, isWidgetTab } from './widgetTypes';
import type { WidgetInstall, WidgetRunSummary } from './widgetTypes';
import type { TaskRunStatus } from '../taskBank';

/**
 * Shape guards for rows read from the not-yet-typed layout store. A row that
 * does not match is reported as `unexpected_shape` by the caller, never
 * silently dropped or coerced.
 */

type Rec = Record<string, unknown>;

const RUN_STATUSES: readonly TaskRunStatus[] = [
  'queued',
  'running',
  'awaiting_approval',
  'delivered',
  'failed',
  'blocked',
  'cancelled',
];

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function str(value: unknown): value is string {
  return typeof value === 'string';
}
function strOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}
function intOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isInteger(value));
}

export const LAYOUT_COLUMNS =
  'id, nonprofit_id, template_id, pinned_version, tab, page_id, position, level, enabled, kept, schedule, parent_install_id, added_by, task_templates(name, kind, descriptor, author_nonprofit_id)';

export const RUN_COLUMNS =
  'id, install_id, status, level, result_summary, result_citations, counted, finished_at, created_at';

/** The v1 facts the database CHECK also holds; the full parse happened on the server. */
function toDescriptor(value: unknown, kind: string): WidgetDescriptorV1 | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || value.version !== 1 || value.kind !== kind || !isWidgetTab(value.tab)) {
    return undefined;
  }
  return value as unknown as WidgetDescriptorV1;
}

export function toWidgetInstall(value: unknown): WidgetInstall | null {
  if (!isRecord(value)) return null;
  const v = value;
  const t = v.task_templates;
  if (
    !str(v.id) ||
    !str(v.nonprofit_id) ||
    !str(v.template_id) ||
    typeof v.pinned_version !== 'number' ||
    !isWidgetTab(v.tab) ||
    !strOrNull(v.page_id) ||
    !intOrNull(v.position) ||
    !isWidgetLevel(v.level) ||
    typeof v.enabled !== 'boolean' ||
    typeof v.kept !== 'boolean' ||
    !strOrNull(v.schedule) ||
    !strOrNull(v.parent_install_id) ||
    !strOrNull(v.added_by) ||
    !isRecord(t) ||
    !str(t.name) ||
    !str(t.author_nonprofit_id) ||
    !isWidgetKind(t.kind)
  ) {
    return null;
  }
  const descriptor = toDescriptor(t.descriptor ?? null, t.kind);
  if (descriptor === undefined) return null;
  return {
    id: v.id,
    nonprofitId: v.nonprofit_id,
    templateId: v.template_id,
    pinnedVersion: v.pinned_version,
    tab: v.tab,
    pageId: v.page_id,
    position: v.position,
    level: v.level,
    enabled: v.enabled,
    kept: v.kept,
    schedule: v.schedule,
    parentInstallId: v.parent_install_id,
    addedBy: v.added_by,
    name: t.name,
    templateAuthorNonprofitId: t.author_nonprofit_id,
    kind: t.kind,
    descriptor,
  };
}

export function toRunSummary(value: unknown): WidgetRunSummary | null {
  if (!isRecord(value)) return null;
  const v = value;
  if (
    !str(v.id) ||
    !str(v.install_id) ||
    !RUN_STATUSES.includes(v.status as TaskRunStatus) ||
    (v.level !== null && !isWidgetLevel(v.level)) ||
    !strOrNull(v.result_summary) ||
    !Array.isArray(v.result_citations) ||
    typeof v.counted !== 'boolean' ||
    !strOrNull(v.finished_at) ||
    !str(v.created_at)
  ) {
    return null;
  }
  return {
    runId: v.id,
    installId: v.install_id,
    status: v.status as TaskRunStatus,
    level: isWidgetLevel(v.level) ? v.level : null,
    resultSummary: v.result_summary,
    resultCitations: v.result_citations as Json[],
    counted: v.counted,
    finishedAt: v.finished_at,
    createdAt: v.created_at,
  };
}
