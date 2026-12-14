import { supabase } from '@lib/supabaseClient';

/**
 * Read-only feed of what widget tasks drafted at Suggest, for the Tasks pane.
 *
 * A Suggest run writes ONE `task_runs` row (status `delivered`, level
 * `suggest`) and stages nothing: Suggest means Phil only proposes. So the
 * draft lives in `result_summary`, and this feed is how it reaches the one
 * place people decide on Phil's work. Acting on a draft goes through Phil and
 * the normal approval path; this module never writes.
 *
 * RLS (`task_runs_select`) admits active members with a role in the org; the
 * filters here add the org, the window and the status only. Errors return
 * typed, never as an empty list.
 *
 * `task_runs` and its joins postdate `src/types/supabase.ts`, so the read goes
 * through one narrow structural cast, as `widgetDb.ts` does. Remove it when
 * `npm run types:supabase` regenerates.
 */

export interface TaskDraftRow {
  runId: string;
  installId: string | null;
  /** The widget's name, from its template. */
  title: string;
  /** The tab the widget sits on (financials, donors, programs, ...). */
  tab: string | null;
  draft: string;
  finishedAt: string;
}

export interface TaskDraftFeedResult {
  data: TaskDraftRow[];
  error: Error | null;
}

const DRAFT_WINDOW_DAYS = 14;
const DRAFT_LIMIT = 20;
const COLUMNS =
  'id, install_id, result_summary, finished_at, created_at, task_installs(tab, task_templates(name))';

interface DbError {
  message?: string;
}
interface DraftQuery extends PromiseLike<{ data: unknown; error: DbError | null }> {
  eq(column: string, value: string): DraftQuery;
  is(column: string, value: null): DraftQuery;
  gte(column: string, value: string): DraftQuery;
  order(column: string, options: { ascending: boolean }): DraftQuery;
  limit(count: number): DraftQuery;
}
interface DraftClient {
  from(table: 'task_runs'): { select(columns: string): DraftQuery };
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** One embedded row, whether PostgREST returned it as an object or a one-item array. */
function embedded(value: unknown): Record<string, unknown> | null {
  return Array.isArray(value) ? record(value[0]) : record(value);
}

export function toTaskDraftRow(raw: unknown): TaskDraftRow | null {
  const row = record(raw);
  const runId = text(row?.id);
  const draft = text(row?.result_summary);
  const finishedAt = text(row?.finished_at) ?? text(row?.created_at);
  if (!row || !runId || !draft || !finishedAt) return null;
  const install = embedded(row.task_installs);
  const template = embedded(install?.task_templates);
  return {
    runId,
    installId: text(row.install_id),
    title: text(template?.name) ?? 'A task on your workspace',
    tab: text(install?.tab),
    draft,
    finishedAt,
  };
}

export async function listTaskDrafts(
  nonprofitId: string,
  now: Date = new Date(),
): Promise<TaskDraftFeedResult> {
  if (!nonprofitId) return { data: [], error: null };
  const since = new Date(now.getTime() - DRAFT_WINDOW_DAYS * 86_400_000).toISOString();
  const client = supabase as unknown as DraftClient;
  const { data, error } = await client
    .from('task_runs')
    .select(COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('status', 'delivered')
    .eq('level', 'suggest')
    .is('deleted_at', null)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(DRAFT_LIMIT);
  if (error) {
    return { data: [], error: new Error(error.message?.trim() || 'Could not load task drafts.') };
  }
  const rows = Array.isArray(data) ? data : [];
  return {
    data: rows.map(toTaskDraftRow).filter((r): r is TaskDraftRow => r !== null),
    error: null,
  };
}

export const taskDraftFeed = { listTaskDrafts };
