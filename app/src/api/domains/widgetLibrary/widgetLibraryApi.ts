import type { WidgetTab } from '@lib/widgetDescriptorV1';
import { WIDGET_KINDS, WIDGET_TABS } from '@lib/widgetDescriptorV1';
import { api } from '../../client';
import { TaskBankError } from '../taskBank';
import type { TaskBankResult, TaskTemplateReviewStatus } from '../taskBank';

type WidgetKind = (typeof WIDGET_KINDS)[number];
type LibraryWorkspace = 'programs' | 'grants' | 'donors' | 'financials';
type LibrarySource = 'team' | 'shared';

export interface WidgetLibraryTemplate {
  id: string;
  name: string;
  summary: string;
  kind: WidgetKind;
  source: LibrarySource;
  installable: boolean;
  reviewStatus: TaskTemplateReviewStatus;
}

export interface WidgetLibraryCatalog {
  templates: WidgetLibraryTemplate[];
  truncated: boolean;
}

interface DbError {
  message: string;
  code?: string;
}
interface DbResult {
  data: unknown;
  error: DbError | null;
}
interface Query extends PromiseLike<DbResult> {
  eq(column: string, value: string): Query;
  is(column: string, value: null): Query;
  order(column: string, options: { ascending: boolean }): Query;
  limit(count: number): Query;
}
interface Client {
  from(table: 'task_templates'): { select(columns: string): Query };
  auth: {
    getSession?(): Promise<{
      data: { session: { user?: { id?: string } | null } | null };
      error?: unknown;
    }>;
    getUser?(): Promise<{ data: { user: { id: string } | null }; error?: unknown }>;
  };
}

const LIST_CAP = 200;
const TEMPLATE_COLUMNS =
  'id, author_nonprofit_id, name, summary, kind, descriptor, visibility, review_status, created_at, deleted_at';
const REVIEW_STATUSES: readonly TaskTemplateReviewStatus[] = [
  'draft',
  'checks_passed',
  'listed',
  'rejected',
  'retired',
];
const WORKSPACES: readonly LibraryWorkspace[] = ['programs', 'grants', 'donors', 'financials'];

function client(): Client {
  return api.supabase as unknown as Client;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isWorkspace(value: string): value is LibraryWorkspace {
  return WORKSPACES.includes(value as LibraryWorkspace);
}

function isTab(value: unknown): value is WidgetTab {
  return typeof value === 'string' && (WIDGET_TABS as readonly string[]).includes(value);
}

function toTemplate(
  value: unknown,
  nonprofitId: string,
): (WidgetLibraryTemplate & { tab: WidgetTab | null }) | null {
  if (!isRecord(value)) return null;
  const row = value;
  if (
    typeof row.id !== 'string' ||
    typeof row.author_nonprofit_id !== 'string' ||
    typeof row.name !== 'string' ||
    typeof row.summary !== 'string' ||
    !WIDGET_KINDS.includes(row.kind as WidgetKind) ||
    (row.visibility !== 'private' && row.visibility !== 'shared') ||
    !REVIEW_STATUSES.includes(row.review_status as TaskTemplateReviewStatus) ||
    typeof row.created_at !== 'string' ||
    row.deleted_at !== null
  )
    return null;
  const descriptor = row.descriptor;
  let tab: WidgetTab | null = null;
  if (descriptor !== null) {
    if (
      !isRecord(descriptor) ||
      descriptor.version !== 1 ||
      descriptor.kind !== row.kind ||
      !isTab(descriptor.tab)
    )
      return null;
    tab = descriptor.tab;
  }
  const kind = row.kind as WidgetKind;
  const reviewStatus = row.review_status as TaskTemplateReviewStatus;
  return {
    id: row.id,
    name: row.name,
    summary: row.summary,
    kind,
    source: row.author_nonprofit_id === nonprofitId ? 'team' : 'shared',
    installable:
      reviewStatus !== 'rejected' &&
      reviewStatus !== 'retired' &&
      (kind === 'task' || descriptor !== null),
    reviewStatus,
    tab,
  };
}

function failure(
  message: string,
  code: 'invalid_input' | 'signed_out' | 'database' | 'unexpected_shape',
): TaskBankResult<WidgetLibraryCatalog> {
  return { data: null, error: new TaskBankError(message, code) };
}

async function listForWorkspace(
  nonprofitId: string,
  workspace: string,
): Promise<TaskBankResult<WidgetLibraryCatalog>> {
  if (!nonprofitId.trim() || !isWorkspace(workspace)) {
    return failure('An organization and a known workspace are required.', 'invalid_input');
  }
  try {
    const authClient = client().auth;
    const sessionUser =
      typeof authClient?.getSession === 'function'
        ? await authClient
            .getSession()
            .then((res) => (res.error ? null : (res.data?.session?.user ?? null)))
        : typeof authClient?.getUser === 'function'
          ? await authClient.getUser().then((res) => (res.error ? null : (res.data?.user ?? null)))
          : null;
    if (!sessionUser) return failure('Sign in to see widgets.', 'signed_out');

    const own = await client()
      .from('task_templates')
      .select(TEMPLATE_COLUMNS)
      .eq('author_nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(LIST_CAP + 1);
    if (own.error) return failure(own.error.message || 'Widgets could not be read.', 'database');
    const shared = await client()
      .from('task_templates')
      .select(TEMPLATE_COLUMNS)
      .eq('visibility', 'shared')
      .eq('review_status', 'listed')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(LIST_CAP + 1);
    if (shared.error)
      return failure(shared.error.message || 'Shared widgets could not be read.', 'database');
    if (!Array.isArray(own.data) || !Array.isArray(shared.data)) {
      return failure('The widget library came back in an unexpected shape.', 'unexpected_shape');
    }

    const templates: WidgetLibraryTemplate[] = [];
    const seen = new Set<string>();
    for (const [rows, source] of [
      [own.data, 'team'],
      [shared.data, 'shared'],
    ] as const) {
      for (const raw of rows.slice(0, LIST_CAP)) {
        const row = toTemplate(raw, nonprofitId);
        if (!row)
          return failure(
            'The widget library came back in an unexpected shape.',
            'unexpected_shape',
          );
        if (source === 'team' && row.source !== 'team') continue;
        if (source === 'shared' && (row.source !== 'shared' || row.reviewStatus !== 'listed'))
          continue;
        if (row.tab !== null && row.tab !== workspace) continue;
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        const { tab: _tab, ...item } = row;
        templates.push(item);
      }
    }
    return {
      data: { templates, truncated: own.data.length > LIST_CAP || shared.data.length > LIST_CAP },
      error: null,
    };
  } catch {
    return failure('The widget library could not be read.', 'database');
  }
}

export const widgetLibraryApi = { listForWorkspace };
