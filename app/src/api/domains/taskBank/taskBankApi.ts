import { api } from '../../client';
import {
  INSTALL_COLUMNS,
  TEMPLATE_COLUMNS,
  toInstallRow,
  toRows,
  toTemplateRow,
  toUsageRunRow,
} from './taskBankRows';
import { TaskBankError, draftProblems, isTaskLevel } from './taskBankTypes';
import type {
  InstallTemplateParams,
  TaskBankResult,
  TaskInstallRow,
  TaskTemplateDraft,
  TaskTemplateRow,
} from './taskBankTypes';

/**
 * Task bank data access (TASK-BANK-001). Reads and writes go direct under RLS:
 * templates are visible to their author org's active members, or to anyone
 * signed in once listed; only active admins and owners create or install.
 * Runs are read-only here: the runtime writes them with service_role.
 *
 * The tables are not in the generated `Database` type until the migration is
 * applied, so the client is viewed through the narrow structural interface
 * below (one localized cast, no `any`). Remove it when the types regenerate.
 */

interface DbError {
  message: string;
  code?: string;
  details?: string | null;
}
interface DbResult {
  data: unknown;
  error: DbError | null;
}
interface Query extends PromiseLike<DbResult> {
  eq(column: string, value: string | number | boolean): Query;
  is(column: string, value: null): Query;
  gte(column: string, value: string): Query;
  lt(column: string, value: string): Query;
  order(column: string, options: { ascending: boolean }): Query;
  limit(count: number): Query;
  range(from: number, to: number): Query;
  maybeSingle(): PromiseLike<DbResult>;
}

/** Every list read is bounded (query gate QH-01). */
const TEMPLATE_LIST_CAP = 200;
const INSTALL_LIST_CAP = 500;
const USAGE_PAGE_SIZE = 1000;
interface InsertQuery extends PromiseLike<DbResult> {
  select(columns: string): { single(): PromiseLike<DbResult> };
}
interface TaskBankClient {
  from(table: string): {
    select(columns: string): Query;
    insert(row: Record<string, unknown>): InsertQuery;
  };
  auth: {
    getSession?(): Promise<{
      data: { session: { user?: { id?: string } | null } | null };
      error?: unknown;
    }>;
    getUser?(): Promise<{ data: { user: { id: string } | null }; error?: unknown }>;
  };
}

function client(): TaskBankClient {
  return api.supabase as unknown as TaskBankClient;
}

function dbFailure(error: DbError, fallback: string): TaskBankError {
  return new TaskBankError(
    error.message || fallback,
    'database',
    error.details ?? error.code ?? null,
  );
}

function shapeFailure(what: string): TaskBankError {
  return new TaskBankError(`The ${what} came back in an unexpected shape.`, 'unexpected_shape');
}

async function currentUserId(): Promise<string | null> {
  const auth = client().auth;
  if (typeof auth?.getSession === 'function') {
    const res = await auth.getSession();
    if (res.error) return null;
    return res.data?.session?.user?.id ?? null;
  }
  if (typeof auth?.getUser === 'function') {
    const res = await auth.getUser();
    if (res.error) return null;
    return res.data?.user?.id ?? null;
  }
  return null;
}

/** An action belongs to an area when it is the area or is namespaced under it (`donors.thank_you`). */
function inArea(template: TaskTemplateRow, area: string): boolean {
  return template.allowed_actions.some(
    (action) => action === area || action.startsWith(`${area}.`),
  );
}

/** First instant of the UTC calendar month holding `now`, and of the month after. */
export function monthWindow(now: Date): { start: string; end: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

export interface WidgetCreationQuota {
  planType: string;
  customCount: number;
  customMax: number;
  canCreateCustom: boolean;
  allowedLevels: Array<'suggest' | 'approve' | 'auto'>;
}

export function resolveWidgetTierQuota(
  planType: string | null | undefined,
  customCount = 0,
): WidgetCreationQuota {
  const normalized = (planType ?? 'free').trim().toLowerCase() || 'free';
  if (
    normalized === 'pro' ||
    normalized === 'pro_max' ||
    normalized === 'verified' ||
    normalized === 'verified_partner' ||
    normalized === 'os' ||
    normalized === 'enterprise'
  ) {
    return {
      planType: normalized,
      customCount,
      customMax: Number.POSITIVE_INFINITY,
      canCreateCustom: true,
      allowedLevels: ['suggest', 'approve', 'auto'],
    };
  }
  if (normalized === 'plus') {
    return {
      planType: 'plus',
      customCount,
      customMax: 5,
      canCreateCustom: customCount < 5,
      allowedLevels: ['suggest', 'approve'],
    };
  }
  return {
    planType: 'free',
    customCount,
    customMax: 0,
    canCreateCustom: false,
    allowedLevels: ['suggest'],
  };
}

async function listListedTemplates(
  options: { area?: string } = {},
): Promise<TaskBankResult<TaskTemplateRow[]>> {
  const res = await client()
    .from('task_templates')
    .select(TEMPLATE_COLUMNS)
    .eq('visibility', 'shared')
    .eq('review_status', 'listed')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    // The shared catalog is reviewed by hand, so it is small; the cap keeps a
    // runaway listing from pulling the whole table into one response.
    .limit(TEMPLATE_LIST_CAP);
  if (res.error) return { data: null, error: dbFailure(res.error, 'Templates could not be read.') };
  const rows = toRows(res.data, toTemplateRow);
  if (!rows) return { data: null, error: shapeFailure('template list') };
  const area = options.area?.trim();
  return { data: area ? rows.filter((row) => inArea(row, area)) : rows, error: null };
}

async function getTemplate(id: string): Promise<TaskBankResult<TaskTemplateRow>> {
  if (!id)
    return { data: null, error: new TaskBankError('A template id is required.', 'invalid_input') };
  const res = await client()
    .from('task_templates')
    .select(TEMPLATE_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (res.error)
    return { data: null, error: dbFailure(res.error, 'The template could not be read.') };
  if (res.data === null) return { data: null, error: null };
  const row = toTemplateRow(res.data);
  return row ? { data: row, error: null } : { data: null, error: shapeFailure('template') };
}

/** Always a private draft at version 1, with its version 1 snapshot written beside it. */
async function createTemplate(
  draft: TaskTemplateDraft,
  options?: { planType?: string | null; currentCustomCount?: number },
): Promise<TaskBankResult<TaskTemplateRow>> {
  const problems = draftProblems(draft);
  if (problems.length) {
    const code = isTaskLevel(draft.defaultLevel) ? 'invalid_draft' : 'invalid_level';
    return {
      data: null,
      error: new TaskBankError('The template draft is not valid.', code, problems.join('; ')),
    };
  }
  if (options?.planType !== undefined) {
    const quota = resolveWidgetTierQuota(options.planType, options.currentCustomCount ?? 0);
    if (!quota.canCreateCustom) {
      const msg =
        quota.customMax === 0
          ? 'Custom widget creation requires the Plus, Pro, or Enterprise plan. Upgrade to Plus ($50/mo) to create up to 5 custom widgets.'
          : 'Plus plan includes up to 5 custom widgets. Upgrade to Pro ($250/mo) for unlimited custom widgets.';
      const requiredTier = quota.customMax === 0 ? 'plus' : 'pro';
      return { data: null, error: new TaskBankError(msg, 'forbidden', requiredTier) };
    }
    if (!(quota.allowedLevels as readonly string[]).includes(draft.defaultLevel)) {
      return {
        data: null,
        error: new TaskBankError(
          'Approve mode requires the Plus, Pro, or Enterprise plan. Keep this task at Suggest on Standard, or upgrade to Plus ($50/mo).',
          'forbidden',
          'plus',
        ),
      };
    }
  }
  const userId = await currentUserId();
  if (!userId)
    return { data: null, error: new TaskBankError('Sign in to create a template.', 'signed_out') };

  const body = {
    instructions: draft.instructions,
    allowed_actions: draft.allowedActions,
    schedule: draft.schedule,
    schedule_event: draft.scheduleEvent ?? null,
    default_level: draft.defaultLevel,
    size_units: draft.sizeUnits ?? 1,
  };
  const created = await client()
    .from('task_templates')
    .insert({
      ...body,
      author_nonprofit_id: draft.authorNonprofitId,
      author_user_id: userId,
      name: draft.name.trim(),
      summary: draft.summary,
      visibility: 'private',
      review_status: 'draft',
      current_version: 1,
    })
    .select(TEMPLATE_COLUMNS)
    .single();
  if (created.error)
    return { data: null, error: dbFailure(created.error, 'The template could not be created.') };
  const template = toTemplateRow(created.data);
  if (!template) return { data: null, error: shapeFailure('new template') };

  const snapshot = await client()
    .from('task_template_versions')
    .insert({
      ...body,
      template_id: template.id,
      version: 1,
      author_nonprofit_id: template.author_nonprofit_id,
    });
  if (snapshot.error) {
    const error = dbFailure(snapshot.error, 'The template version could not be saved.');
    return {
      data: null,
      error: new TaskBankError(
        `Template ${template.id} was created but its version 1 snapshot was not saved, so it cannot be installed yet.`,
        'database',
        error.message,
      ),
    };
  }
  return { data: template, error: null };
}

/** Installs pin the template's current_version, at suggest or approve only. */
async function installTemplate(
  params: InstallTemplateParams,
  options?: { planType?: string | null },
): Promise<TaskBankResult<TaskInstallRow>> {
  if (!isTaskLevel(params.level)) {
    return {
      data: null,
      error: new TaskBankError('Level must be suggest or approve.', 'invalid_level', params.level),
    };
  }
  if (!params.nonprofitId || !params.templateId) {
    return {
      data: null,
      error: new TaskBankError('An org and a template are required.', 'invalid_input'),
    };
  }
  if (options?.planType !== undefined) {
    const quota = resolveWidgetTierQuota(options.planType, 0);
    if (!quota.allowedLevels.includes(params.level)) {
      return {
        data: null,
        error: new TaskBankError(
          'Approve mode requires the Plus, Pro, or Enterprise plan. Install at Suggest for free, or upgrade to Plus ($50/mo).',
          'forbidden',
          'plus',
        ),
      };
    }
  }
  const userId = await currentUserId();
  if (!userId)
    return { data: null, error: new TaskBankError('Sign in to install a template.', 'signed_out') };

  const found = await getTemplate(params.templateId);
  if (found.error) return { data: null, error: found.error };
  if (!found.data) {
    return {
      data: null,
      error: new TaskBankError('That template is not available to this org.', 'not_found'),
    };
  }
  const res = await client()
    .from('task_installs')
    .insert({
      nonprofit_id: params.nonprofitId,
      template_id: found.data.id,
      pinned_version: found.data.current_version,
      level: params.level,
      installed_by: userId,
    })
    .select(INSTALL_COLUMNS)
    .single();
  if (res.error)
    return { data: null, error: dbFailure(res.error, 'The template could not be installed.') };
  const row = toInstallRow(res.data);
  return row ? { data: row, error: null } : { data: null, error: shapeFailure('install') };
}

async function listInstalls(nonprofitId: string): Promise<TaskBankResult<TaskInstallRow[]>> {
  if (!nonprofitId) return { data: [], error: null };
  const res = await client()
    .from('task_installs')
    .select(INSTALL_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(INSTALL_LIST_CAP);
  if (res.error) return { data: null, error: dbFailure(res.error, 'Installs could not be read.') };
  const rows = toRows(res.data, toInstallRow);
  return rows ? { data: rows, error: null } : { data: null, error: shapeFailure('install list') };
}

/**
 * Units of COUNTED runs created in the UTC calendar month holding `now`. Only a
 * delivered run can be counted (a DB CHECK); the filter is repeated here so a
 * stray row can never inflate a bill.
 */
async function getMonthlyUsedUnits(
  nonprofitId: string,
  now: Date,
): Promise<TaskBankResult<number>> {
  if (!nonprofitId)
    return { data: null, error: new TaskBankError('An org is required.', 'invalid_input') };
  const { start, end } = monthWindow(now);
  // A bill must count every run, so this pages to the end instead of capping:
  // each request is bounded by .range(), and the loop stops on a short page.
  const collected: unknown[] = [];
  for (let from = 0; ; from += USAGE_PAGE_SIZE) {
    const res = await client()
      .from('task_runs')
      .select('units, counted, status, created_at')
      .eq('nonprofit_id', nonprofitId)
      .eq('counted', true)
      .gte('created_at', start)
      .lt('created_at', end)
      .order('created_at', { ascending: true })
      .range(from, from + USAGE_PAGE_SIZE - 1);
    if (res.error) return { data: null, error: dbFailure(res.error, 'Usage could not be read.') };
    const page = Array.isArray(res.data) ? res.data : [];
    collected.push(...page);
    if (page.length < USAGE_PAGE_SIZE) break;
  }
  const rows = toRows(collected, toUsageRunRow);
  if (!rows) return { data: null, error: shapeFailure('usage') };
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  const units = rows
    .filter((row) => {
      const at = Date.parse(row.created_at);
      return row.counted && row.status === 'delivered' && at >= startMs && at < endMs;
    })
    .reduce((sum, row) => sum + row.units, 0);
  return { data: units, error: null };
}

async function getWidgetCreationQuota(
  nonprofitId: string,
): Promise<TaskBankResult<WidgetCreationQuota>> {
  if (!nonprofitId)
    return { data: null, error: new TaskBankError('An org is required.', 'invalid_input') };
  const [orgRes, tplRes] = await Promise.all([
    client().from('nonprofits').select('plan_type').eq('id', nonprofitId).maybeSingle(),
    client()
      .from('task_templates')
      .select('id')
      .eq('author_nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .limit(TEMPLATE_LIST_CAP),
  ]);
  if (orgRes.error)
    return { data: null, error: dbFailure(orgRes.error, 'Organization plan could not be read.') };
  if (tplRes.error)
    return { data: null, error: dbFailure(tplRes.error, 'Custom widgets could not be counted.') };
  const orgRow =
    orgRes.data && typeof orgRes.data === 'object' ? (orgRes.data as Record<string, unknown>) : {};
  const planType = typeof orgRow.plan_type === 'string' ? orgRow.plan_type : 'free';
  const customCount = Array.isArray(tplRes.data) ? tplRes.data.length : 0;
  return { data: resolveWidgetTierQuota(planType, customCount), error: null };
}

export const taskBankApi = {
  listListedTemplates,
  getTemplate,
  createTemplate,
  installTemplate,
  listInstalls,
  getMonthlyUsedUnits,
  getWidgetCreationQuota,
};
