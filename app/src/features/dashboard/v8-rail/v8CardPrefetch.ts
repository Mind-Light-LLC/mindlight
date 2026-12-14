/* eslint-disable no-restricted-syntax -- V8 workspace preloader warms lazy feature chunks ahead of navigation. */
import type { QueryClient } from '@tanstack/react-query';
import {
  campaignsApi,
  eventsApi,
  financialsApi,
  getNonprofitById,
  grantMilestonesApi,
  grantsApi,
  isWorkspaceCardTab,
  listDonorPledges,
  listMemberTasksAssignedToMe,
  memberTasksApi,
  queryPrograms,
  teamApi,
  workspaceCardLayoutApi,
} from '@api';
import { queryKeys } from '@lib/queryKeys';

const DEDUPE_WINDOW_MS = 10_000;
const HOME_STALE_MS = 60_000;
const WORKSPACE_STALE_MS = 5 * 60_000;
const SIX_MONTHS_MS = 183 * 24 * 60 * 60 * 1000;
const UNCLAIMED_ID = 'unclaimed-user-dashboard';

const V8_PRIMARY_PREFETCH_TABS = ['home', 'financials', 'grants', 'donors', 'programs'] as const;

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};
type ApiRead = PromiseLike<{ data?: unknown; error?: unknown }>;
type QueryBatch = ReadonlyArray<readonly [readonly unknown[], () => Promise<unknown>]>;

const recentPrefetches = new Map<string, number>();

export function resetV8PrefetchCacheForTests(): void {
  recentPrefetches.clear();
}

export function resolveV8PrefetchRootTab(tabOrPillId: string | null | undefined): string | null {
  const trimmed = typeof tabOrPillId === 'string' ? tabOrPillId.trim() : '';
  if (!trimmed) return null;
  const raw = trimmed.startsWith('custom:') ? (trimmed.split(':')[1] ?? '') : trimmed.split(':')[0];
  if (!raw) return null;
  if (raw === 'finances') return 'financials';
  if (raw === 'overview' || raw === 'trail' || raw === 'about' || raw === 'impact') return 'home';
  return raw === 'volunteers' ? 'team' : raw;
}

const isoLocalDay = (at: Date): string =>
  `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;

async function rowsOf<T = unknown>(read: ApiRead, label = 'records'): Promise<T[]> {
  const { data, error } = await read;
  if (error) throw new Error(`Could not read ${label}.`);
  return Array.isArray(data) ? (data as T[]) : [];
}

async function dataOf<T = unknown>(read: ApiRead, fallback: T): Promise<T> {
  const { data, error } = await read;
  if (error) throw error instanceof Error ? error : new Error('Read failed.');
  return (data ?? fallback) as T;
}

function reuseCountOf(metadata: unknown): number {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return 0;
  const record = metadata as Record<string, unknown>;
  if (typeof record.reuse_count === 'number' && Number.isFinite(record.reuse_count)) {
    return Math.max(0, Math.floor(record.reuse_count));
  }
  return Array.isArray(record.reused_in) ? record.reused_in.length : 0;
}

/** Exact same `{ current, history }` shape as GrantsPageDataProvider. */
function parseGrantAnswerLibrary(rows: unknown, now = new Date()) {
  const current: Array<Record<string, unknown>> = [];
  const history: Array<Record<string, unknown>> = [];
  if (!Array.isArray(rows)) return { current, history };

  const parsed: Array<Record<string, unknown>> = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    const text = typeof row.content === 'string' ? row.content.trim() : '';
    if (row.source_type !== 'grant_answer' || !id || !text) continue;
    const sup =
      typeof row.superseded_at === 'string' && row.superseded_at ? row.superseded_at : null;
    const updatedAt =
      (typeof row.updated_at === 'string' && row.updated_at.trim()) ||
      (typeof row.created_at === 'string' && row.created_at.trim()) ||
      null;
    const kind =
      row.supersede_kind === 'superseded' || row.supersede_kind === 'abandoned'
        ? row.supersede_kind
        : null;
    const ts = updatedAt ? Date.parse(updatedAt) : Number.NaN;
    parsed.push({
      id,
      label: (typeof row.label === 'string' && row.label.trim()) || 'Past answer',
      text,
      supersededAt: sup,
      supersedeKind: sup ? kind : null,
      updatedAt,
      wordCount: text.split(/\s+/).filter(Boolean).length,
      reuseCount: reuseCountOf(row.metadata),
      stale: !sup && !Number.isNaN(ts) && now.getTime() - ts >= SIX_MONTHS_MS,
    });
  }

  for (const entry of parsed.reverse()) {
    (entry.supersededAt ? history : current).push(entry);
  }
  return { current, history };
}

const CHUNK_PRELOADERS: Readonly<Record<string, () => void>> = {
  home: () => {
    void import('@features/home').then((m) => m.HomeView);
  },
  financials: () => {
    void import('@features/financials').then((m) => m.FinancialsView);
  },
  grants: () => {
    void import('@features/grants').then((m) => m.GrantsView);
  },
  donors: () => {
    void import('@features/donors').then((m) => m.DonorsView);
  },
  programs: () => {
    void import('@features/programs').then((m) => m.ProgramsView);
  },
};

function warmBatch(qc: QueryClient, staleTime: number, batch: QueryBatch): void {
  for (const [queryKey, queryFn] of batch) {
    void qc.prefetchQuery({ queryKey, queryFn, staleTime });
  }
}

function warmTabQueries(qc: QueryClient, rootTab: string, id: string): void {
  if (rootTab === 'home') {
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    warmBatch(qc, HOME_STALE_MS, [
      [
        ['home', 'card-grid', 'my-tasks', id],
        () => rowsOf(listMemberTasksAssignedToMe(id), 'your tasks'),
      ],
      [['home', 'card-grid', 'bills', id], () => rowsOf(financialsApi.listInvoices(id), 'bills')],
      [['home', 'card-grid', 'pledges', id], () => rowsOf(listDonorPledges(id), 'pledges')],
      [
        ['home', 'card-grid', 'events', id, isoLocalDay(dayStart)],
        () => rowsOf(eventsApi.listUpcomingForInbox(id, dayStart.toISOString()), 'events'),
      ],
    ]);
    warmBatch(qc, WORKSPACE_STALE_MS, [
      [
        queryKeys.grants.applications(id),
        () => rowsOf(grantsApi.listApplicationsEnriched(id), 'grants'),
      ],
    ]);
    return;
  }

  if (rootTab === 'grants') {
    warmBatch(qc, WORKSPACE_STALE_MS, [
      [
        queryKeys.grants.applications(id),
        () => rowsOf(grantsApi.listApplicationsEnriched(id), 'grants'),
      ],
      [queryKeys.team.list(id), () => rowsOf(teamApi.list(id), 'team')],
      [['grants', 'memberTasks', id], () => dataOf(memberTasksApi.listForNonprofit(id), [])],
      [
        queryKeys.grants.allMilestones(id),
        () => dataOf(grantMilestonesApi.listForNonprofit(id), []),
      ],
      [
        ['grants', 'answer-library', id],
        async () => parseGrantAnswerLibrary(await dataOf(grantsApi.listKnowledgeBase(id), [])),
      ],
    ]);
    return;
  }

  if (rootTab === 'financials') {
    warmBatch(qc, WORKSPACE_STALE_MS, [
      [queryKeys.financials.transactions(id), () => dataOf(financialsApi.listTransactions(id), [])],
      [
        queryKeys.financials.accounts(id),
        async () =>
          (
            await rowsOf<{ is_active?: boolean }>(
              financialsApi.listFinancialAccounts(id),
              'accounts',
            )
          ).filter((row) => row.is_active !== false),
      ],
      [
        queryKeys.financials.plaid(id),
        async () => {
          const [connections, accounts] = await Promise.all([
            dataOf(financialsApi.listPlaidConnections(id), []),
            dataOf(financialsApi.listPlaidAccounts(id), []),
          ]);
          return { connections, accounts };
        },
      ],
      [queryKeys.funds.list(id), () => dataOf(financialsApi.listFunds(id), [])],
      [
        ['financials', 'card-grid', 'invoices', id],
        () => rowsOf(financialsApi.listInvoices(id), 'invoices'),
      ],
    ]);
    return;
  }

  if (rootTab === 'memory') {
    warmBatch(qc, HOME_STALE_MS, [
      [
        ['workspace', id, 'memory', 'org'],
        async () => {
          const row = await getNonprofitById(id);
          return typeof row === 'object' && row !== null ? row : null;
        },
      ],
      [
        ['workspace', id, 'memory', 'programs'],
        async () => {
          const rows = await rowsOf<Record<string, unknown>>(queryPrograms(id), 'programs');
          return rows.flatMap((row) =>
            typeof row.name === 'string' && row.name.trim()
              ? [
                  {
                    name: row.name.trim(),
                    status: typeof row.status === 'string' ? row.status : null,
                    updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : null,
                  },
                ]
              : [],
          );
        },
      ],
    ]);
    return;
  }

  if (rootTab === 'programs') {
    warmBatch(qc, WORKSPACE_STALE_MS, [
      [
        queryKeys.campaigns.list(id),
        async () => {
          const { data } = await campaignsApi.queryCampaigns((q) =>
            q.select('*').eq('nonprofit_id', id).order('created_at', { ascending: false }),
          );
          return data || [];
        },
      ],
    ]);
  }
}

export function prefetchV8WorkspacePage(
  queryClient: QueryClient | null | undefined,
  nonprofitId: string | null | undefined,
  tabOrPillId: string | null | undefined,
): void {
  const rootTab = resolveV8PrefetchRootTab(tabOrPillId);
  const orgId = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (!rootTab || !orgId || orgId === UNCLAIMED_ID) return;

  const dedupeKey = `${orgId}::${rootTab}::${queryClient ? 'qc' : 'chunk'}`;
  const now = Date.now();
  const lastAt = recentPrefetches.get(dedupeKey);
  if (lastAt !== undefined && now - lastAt < DEDUPE_WINDOW_MS) return;
  recentPrefetches.set(dedupeKey, now);

  CHUNK_PRELOADERS[rootTab]?.();
  if (isWorkspaceCardTab(rootTab)) {
    void workspaceCardLayoutApi.load(orgId, rootTab, null).catch(() => undefined);
  }
  if (queryClient) warmTabQueries(queryClient, rootTab, orgId);
}

function isAutomatedOrSaveDataBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (navigator.webdriver === true) return true;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return conn?.saveData === true;
}

export function scheduleIdleV8Prefetch(
  queryClient: QueryClient | null | undefined,
  nonprofitId: string | null | undefined,
  skipTab?: string | null,
): () => void {
  const orgId = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (
    !orgId ||
    orgId === UNCLAIMED_ID ||
    typeof window === 'undefined' ||
    isAutomatedOrSaveDataBrowser()
  ) {
    return () => undefined;
  }

  const skippedRoot = resolveV8PrefetchRootTab(skipTab);
  const run = () => {
    for (const tab of V8_PRIMARY_PREFETCH_TABS) {
      if (tab !== skippedRoot) prefetchV8WorkspacePage(queryClient, orgId, tab);
    }
  };

  const idleWin = window as IdleWindow;
  if (typeof idleWin.requestIdleCallback === 'function') {
    const handle = idleWin.requestIdleCallback(run, { timeout: 1500 });
    return () => idleWin.cancelIdleCallback?.(handle);
  }
  const timer = window.setTimeout(run, 300);
  return () => window.clearTimeout(timer);
}
