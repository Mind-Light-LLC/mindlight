import { api } from '../../client';
import type { TaskBankResult, WidgetProposalProvenance } from '../taskBank';
import { toRows } from '../taskBank/taskBankRows';
import {
  currentUserId,
  db,
  dbFailure,
  invalid,
  noRowsTouched,
  shapeFailure,
  signedOut,
  type DbResult,
  type Query,
} from './widgetDb';
import {
  isWorkspaceCardTab,
  toViewCardKey,
  type DynamicViewCardKey,
  type WorkspaceCardTab,
} from './workspaceCardCatalog';

// prettier-ignore
export const CUSTOM_VIEW_SCOPES = ['all_allowed', 'staff_and_up', 'directors_and_up', 'leadership_only'] as const;
export type CustomViewScope = (typeof CUSTOM_VIEW_SCOPES)[number];

// prettier-ignore
export const CUSTOM_VIEW_DATASETS = ['grants', 'donors', 'donations', 'programs', 'funds', 'transactions', 'work_items'] as const;
export type CustomViewDataset = (typeof CUSTOM_VIEW_DATASETS)[number];

// prettier-ignore
export const CUSTOM_VIEW_MARKS = ['gantt', 'bars', 'rings', 'sankey', 'funnel', 'battery', 'area', 'meters', 'table'] as const;
export type CustomViewMark = (typeof CUSTOM_VIEW_MARKS)[number];

export interface CustomViewDescriptor {
  readonly version: 1;
  readonly kind: 'view';
  readonly title: string;
  readonly subtitle?: string;
  readonly tab: WorkspaceCardTab;
  readonly units?: 1 | 2 | 4;
  readonly spec: Readonly<Record<string, unknown>> & {
    readonly dataset: CustomViewDataset;
    readonly mark: CustomViewMark;
  };
}

export interface InstalledViewCard {
  readonly installId: string;
  readonly cardKey: DynamicViewCardKey;
  readonly templateId: string;
  readonly authorNonprofitId: string;
  readonly addedBy: string | null;
  readonly tab: WorkspaceCardTab;
  readonly pageId: string | null;
  readonly viewerScope: CustomViewScope;
  readonly shared: boolean;
  readonly descriptor: CustomViewDescriptor;
  readonly createdAt: string;
}

export interface SharedViewTemplate {
  readonly templateId: string;
  readonly authorNonprofitId: string;
  readonly descriptor: CustomViewDescriptor;
  readonly createdAt: string;
}

export interface SaveCustomViewInput {
  readonly nonprofitId: string;
  readonly descriptor: CustomViewDescriptor;
  readonly viewerScope?: CustomViewScope;
  readonly pageId?: string | null;
  readonly provenance?: WidgetProposalProvenance | null;
}

interface RpcClient {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<DbResult>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGEST_RE = /^[0-9a-f]{64}$/;
const LIST_CAP = 120;
const INSTALL_COLS =
  'id, nonprofit_id, template_id, added_by, tab, page_id, viewer_scope, retired_at, deleted_at, created_at';
const TEMPLATE_COLS =
  'id, author_nonprofit_id, name, summary, kind, descriptor, visibility, review_status, deleted_at, created_at';

const inList = (list: readonly string[], v: unknown): boolean =>
  typeof v === 'string' && list.includes(v);
const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const isScope = (v: unknown): v is CustomViewScope => inList(CUSTOM_VIEW_SCOPES, v);
const asStr = (v: unknown): string => (typeof v === 'string' ? v : '');
const rpcClient = (): RpcClient => api.supabase as unknown as RpcClient;

function parseDescriptor(raw: unknown): CustomViewDescriptor | null {
  if (!isRecord(raw) || raw.version !== 1 || raw.kind !== 'view' || !isWorkspaceCardTab(raw.tab))
    return null;
  const titleLen = typeof raw.title === 'string' ? raw.title.trim().length : 0;
  if (titleLen < 3 || titleLen > 80) return null;
  if (raw.subtitle !== undefined && typeof raw.subtitle !== 'string') return null;
  if (raw.units !== undefined && raw.units !== 1 && raw.units !== 2 && raw.units !== 4) return null;
  if (!isRecord(raw.spec)) return null;
  const { dataset, mark } = raw.spec;
  return inList(CUSTOM_VIEW_DATASETS, dataset) && inList(CUSTOM_VIEW_MARKS, mark)
    ? (raw as unknown as CustomViewDescriptor)
    : null;
}

function validProvenance(p: WidgetProposalProvenance | null | undefined): boolean {
  if (!p || (p.provider !== 'anthropic' && p.provider !== 'openai')) return false;
  const len = typeof p.modelId === 'string' ? p.modelId.trim().length : 0;
  return (
    len >= 1 &&
    len <= 160 &&
    DIGEST_RE.test(p.promptSha256) &&
    Number.isFinite(Date.parse(p.proposedAt))
  );
}

async function listInstalledForPage(
  nonprofitId: string,
  tab: WorkspaceCardTab,
  pageId: string | null = null,
): Promise<TaskBankResult<InstalledViewCard[]>> {
  if (!nonprofitId.trim() || !isWorkspaceCardTab(tab) || (pageId !== null && !UUID_RE.test(pageId)))
    return {
      data: null,
      error: invalid('Valid organization, workspace tab, and page id are required.'),
    };
  if (!(await currentUserId())) return { data: null, error: signedOut('load custom cards') };

  const applyPageFilter = (q: Query): Query =>
    pageId === null ? q.is('page_id', null) : q.eq('page_id', pageId);
  const instRes = await applyPageFilter(
    db()
      .from('task_installs')
      .select(INSTALL_COLS)
      .eq('nonprofit_id', nonprofitId)
      .eq('tab', tab)
      .is('retired_at', null)
      .is('deleted_at', null),
  )
    .order('created_at', { ascending: true })
    .limit(LIST_CAP);
  if (instRes.error)
    return { data: null, error: dbFailure(instRes.error, 'Custom cards could not be read.') };
  const installs = toRows(instRes.data, (r) => (isRecord(r) ? r : null));
  if (!installs) return { data: null, error: shapeFailure('custom card installs') };
  const tplIds = [
    ...new Set(installs.map((r) => asStr(r.template_id)).filter((id) => UUID_RE.test(id))),
  ];
  if (tplIds.length === 0) return { data: [], error: null };

  const tplRes = await db()
    .from('task_templates')
    .select(TEMPLATE_COLS)
    .in('id', tplIds)
    .eq('kind', 'view')
    .is('deleted_at', null)
    .limit(LIST_CAP);
  if (tplRes.error)
    return {
      data: null,
      error: dbFailure(tplRes.error, 'Custom card templates could not be read.'),
    };
  const tplRows = toRows(tplRes.data, (r) => (isRecord(r) ? r : null));
  if (!tplRows) return { data: null, error: shapeFailure('custom card templates') };
  const byId = new Map(tplRows.map((r) => [asStr(r.id), r]));

  const cards: InstalledViewCard[] = [];
  for (const inst of installs) {
    const installId = asStr(inst.id);
    const tpl = byId.get(asStr(inst.template_id));
    const descriptor = tpl ? parseDescriptor(tpl.descriptor) : null;
    if (!UUID_RE.test(installId) || !tpl || !descriptor) continue;
    cards.push({
      installId,
      cardKey: toViewCardKey(installId),
      templateId: asStr(tpl.id),
      authorNonprofitId: asStr(tpl.author_nonprofit_id),
      addedBy: typeof inst.added_by === 'string' ? inst.added_by : null,
      tab,
      pageId: typeof inst.page_id === 'string' ? inst.page_id : null,
      viewerScope: isScope(inst.viewer_scope) ? inst.viewer_scope : 'all_allowed',
      shared: tpl.visibility === 'shared' && tpl.review_status === 'listed',
      descriptor,
      createdAt: asStr(inst.created_at),
    });
  }
  return { data: cards, error: null };
}

async function listSharedTemplates(
  tab?: WorkspaceCardTab,
): Promise<TaskBankResult<SharedViewTemplate[]>> {
  if (!(await currentUserId()))
    return { data: null, error: signedOut('browse shared card templates') };
  const res = await db()
    .from('task_templates')
    .select(TEMPLATE_COLS)
    .eq('kind', 'view')
    .eq('visibility', 'shared')
    .eq('review_status', 'listed')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(LIST_CAP);
  if (res.error)
    return { data: null, error: dbFailure(res.error, 'Shared templates could not be read.') };
  const rows = toRows(res.data, (r) => (isRecord(r) ? r : null));
  if (!rows) return { data: null, error: shapeFailure('shared card templates') };
  const out: SharedViewTemplate[] = [];
  for (const r of rows) {
    const id = asStr(r.id);
    const descriptor = parseDescriptor(r.descriptor);
    if (UUID_RE.test(id) && descriptor && (!tab || descriptor.tab === tab)) {
      out.push({
        templateId: id,
        authorNonprofitId: asStr(r.author_nonprofit_id),
        descriptor,
        createdAt: asStr(r.created_at),
      });
    }
  }
  return { data: out, error: null };
}

async function saveCustomCard(
  input: SaveCustomViewInput,
): Promise<TaskBankResult<{ templateId: string; installId: string; cardKey: DynamicViewCardKey }>> {
  const scope = input.viewerScope ?? 'all_allowed';
  const pageId = input.pageId ?? null;
  if (
    !input.nonprofitId.trim() ||
    !parseDescriptor(input.descriptor) ||
    !isScope(scope) ||
    (pageId !== null && !UUID_RE.test(pageId)) ||
    (input.provenance != null && !validProvenance(input.provenance))
  ) {
    return { data: null, error: invalid('Review the card details before saving.') };
  }
  if (!(await currentUserId())) return { data: null, error: signedOut('save a card') };
  const prov = input.provenance ?? null;
  const res = await rpcClient().rpc('save_custom_view_widget', {
    p_nonprofit_id: input.nonprofitId.trim(),
    p_descriptor: input.descriptor,
    p_viewer_scope: scope,
    p_page_id: pageId,
    p_provider: prov?.provider ?? null,
    p_model_id: prov?.modelId.trim() ?? null,
    p_prompt_sha256: prov?.promptSha256 ?? null,
    p_proposed_at: prov?.proposedAt ?? null,
  });
  if (res.error) return { data: null, error: dbFailure(res.error, 'The card could not be saved.') };
  const tplId = isRecord(res.data) ? asStr(res.data.templateId) : '';
  const instId = isRecord(res.data) ? asStr(res.data.installId) : '';
  return UUID_RE.test(tplId) && UUID_RE.test(instId)
    ? {
        data: { templateId: tplId, installId: instId, cardKey: toViewCardKey(instId) },
        error: null,
      }
    : { data: null, error: shapeFailure('saved custom card') };
}

async function updateViewerScope(
  nonprofitId: string,
  installId: string,
  viewerScope: CustomViewScope,
): Promise<TaskBankResult<{ installId: string; viewerScope: CustomViewScope }>> {
  if (!nonprofitId.trim() || !UUID_RE.test(installId) || !isScope(viewerScope))
    return {
      data: null,
      error: invalid('Valid organization, install id, and scope are required.'),
    };
  if (!(await currentUserId())) return { data: null, error: signedOut('update card visibility') };
  const res = await db()
    .from('task_installs')
    .update({ viewer_scope: viewerScope })
    .eq('id', installId)
    .eq('nonprofit_id', nonprofitId)
    .is('retired_at', null)
    .is('deleted_at', null)
    .select('id, viewer_scope')
    .limit(1);
  if (res.error)
    return { data: null, error: dbFailure(res.error, 'Card visibility could not be updated.') };
  const rows = toRows(res.data, (r) => (isRecord(r) ? r : null));
  if (!rows) return { data: null, error: shapeFailure('updated card visibility') };
  return rows.length > 0
    ? { data: { installId, viewerScope }, error: null }
    : { data: null, error: noRowsTouched('Updating card visibility') };
}

async function publishSharedTemplate(
  nonprofitId: string,
  templateId: string,
  shared: boolean,
): Promise<TaskBankResult<{ templateId: string; shared: boolean }>> {
  if (!nonprofitId.trim() || !UUID_RE.test(templateId))
    return { data: null, error: invalid('Valid organization and template id are required.') };
  if (!(await currentUserId())) return { data: null, error: signedOut('share a card template') };
  const res = await rpcClient().rpc('publish_shared_widget_template', {
    p_nonprofit_id: nonprofitId.trim(),
    p_template_id: templateId,
    p_shared: shared,
  });
  return res.error
    ? { data: null, error: dbFailure(res.error, 'Template sharing could not be updated.') }
    : { data: { templateId, shared }, error: null };
}

export const viewCardsApi = {
  listInstalledForPage,
  listSharedTemplates,
  saveCustomCard,
  updateViewerScope,
  publishSharedTemplate,
};
