import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  loadLayout: vi.fn(() => Promise.resolve({ data: null, error: null })),
  listApplicationsEnriched: vi.fn(() =>
    Promise.resolve({ data: [{ id: 'app-1', title: 'Youth Grant' }], error: null }),
  ),
  listKnowledgeBase: vi.fn(() =>
    Promise.resolve({
      data: [
        {
          id: 'kb-old',
          label: 'Old Mission',
          content: 'Archived mission copy',
          source_type: 'grant_answer',
          superseded_at: '2026-02-01T00:00:00Z',
          supersede_kind: 'superseded',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'kb-cur',
          label: 'Current Mission',
          content: 'We serve Oakland youth',
          source_type: 'grant_answer',
          superseded_at: null,
          updated_at: '2026-10-01T00:00:00Z',
          metadata: { reuse_count: 3 },
        },
      ],
      error: null,
    }),
  ),
  listAllMilestones: vi.fn(() => Promise.resolve({ data: [{ id: 'm-1' }], error: null })),
  listTeam: vi.fn(() => Promise.resolve({ data: [{ id: 't-1' }], error: null })),
  listMemberTasks: vi.fn(() => Promise.resolve({ data: [{ id: 'mt-1' }], error: null })),
  listAssignedToMe: vi.fn(() => Promise.resolve({ data: [{ id: 'my-1' }], error: null })),
  listInvoices: vi.fn(() => Promise.resolve({ data: [{ id: 'inv-1' }], error: null })),
  listPledges: vi.fn(() => Promise.resolve({ data: [{ id: 'pl-1' }], error: null })),
  listUpcomingEvents: vi.fn(() => Promise.resolve({ data: [{ id: 'ev-1' }], error: null })),
  listTransactions: vi.fn(() => Promise.resolve({ data: [{ id: 'tx-1' }], error: null })),
  listAccounts: vi.fn(() =>
    Promise.resolve({
      data: [
        { id: 'acct-1', is_active: true },
        { id: 'acct-2', is_active: false },
      ],
      error: null,
    }),
  ),
  listPlaidConnections: vi.fn(() => Promise.resolve({ data: [{ id: 'pc-1' }], error: null })),
  listPlaidAccounts: vi.fn(() => Promise.resolve({ data: [{ id: 'pa-1' }], error: null })),
  listFunds: vi.fn(() => Promise.resolve({ data: [{ id: 'f-1' }], error: null })),
  getNonprofitById: vi.fn(() => Promise.resolve({ id: 'np-1', name: 'Bay Youth' })),
  queryPrograms: vi.fn(() =>
    Promise.resolve({
      data: [{ name: 'After School', status: 'active', updatedAt: '2026-10-01' }],
      error: null,
    }),
  ),
  queryCampaigns: vi.fn(() => Promise.resolve({ data: [{ id: 'camp-1' }] })),
}));

vi.mock('@api', () => ({
  isWorkspaceCardTab: (tab: unknown) =>
    typeof tab === 'string' && ['home', 'financials', 'grants', 'donors', 'programs'].includes(tab),
  workspaceCardLayoutApi: { load: apiMocks.loadLayout },
  grantsApi: {
    listApplicationsEnriched: apiMocks.listApplicationsEnriched,
    listKnowledgeBase: apiMocks.listKnowledgeBase,
  },
  grantMilestonesApi: { listForNonprofit: apiMocks.listAllMilestones },
  teamApi: { list: apiMocks.listTeam },
  memberTasksApi: { listForNonprofit: apiMocks.listMemberTasks },
  listMemberTasksAssignedToMe: apiMocks.listAssignedToMe,
  financialsApi: {
    listInvoices: apiMocks.listInvoices,
    listTransactions: apiMocks.listTransactions,
    listFinancialAccounts: apiMocks.listAccounts,
    listPlaidConnections: apiMocks.listPlaidConnections,
    listPlaidAccounts: apiMocks.listPlaidAccounts,
    listFunds: apiMocks.listFunds,
  },
  listDonorPledges: apiMocks.listPledges,
  eventsApi: { listUpcomingForInbox: apiMocks.listUpcomingEvents },
  getNonprofitById: apiMocks.getNonprofitById,
  queryPrograms: apiMocks.queryPrograms,
  campaignsApi: { queryCampaigns: apiMocks.queryCampaigns },
}));

vi.mock('@features/home', () => ({ HomeView: () => null }));
vi.mock('@features/financials', () => ({ FinancialsView: () => null }));
vi.mock('@features/grants', () => ({ GrantsView: () => null }));
vi.mock('@features/donors', () => ({ DonorsView: () => null }));
vi.mock('@features/programs', () => ({ ProgramsView: () => null }));
vi.mock('@features/phil-page', () => ({ PhilTabBody: () => null }));

import { queryKeys } from '@lib/queryKeys';
import {
  prefetchV8WorkspacePage,
  resetV8PrefetchCacheForTests,
  resolveV8PrefetchRootTab,
  scheduleIdleV8Prefetch,
} from './v8CardPrefetch';

describe('v8CardPrefetch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetV8PrefetchCacheForTests();
  });

  it('normalizes sub-tabs, aliases, and custom workspace pill ids to root tabs', () => {
    expect(resolveV8PrefetchRootTab('grants:timeline')).toBe('grants');
    expect(resolveV8PrefetchRootTab('finances')).toBe('financials');
    expect(resolveV8PrefetchRootTab('overview')).toBe('home');
    expect(resolveV8PrefetchRootTab('custom:programs:food-pantry')).toBe('programs');
    expect(resolveV8PrefetchRootTab('')).toBeNull();
  });

  it('warms exact Grants query keys, partitioned answer library shape, and saved layout once per window', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    prefetchV8WorkspacePage(qc, 'np-1', 'grants:timeline');
    // Immediate repeat hover is deduplicated
    prefetchV8WorkspacePage(qc, 'np-1', 'grants');

    await vi.waitFor(() => {
      expect(qc.getQueryData(queryKeys.grants.applications('np-1'))).toEqual([
        { id: 'app-1', title: 'Youth Grant' },
      ]);
      expect(qc.getQueryData(['grants', 'answer-library', 'np-1'])).toMatchObject({
        current: [
          expect.objectContaining({ id: 'kb-cur', label: 'Current Mission', reuseCount: 3 }),
        ],
        history: [expect.objectContaining({ id: 'kb-old', supersedeKind: 'superseded' })],
      });
    });

    expect(apiMocks.loadLayout).toHaveBeenCalledTimes(1);
    expect(apiMocks.loadLayout).toHaveBeenCalledWith('np-1', 'grants', null);
    expect(apiMocks.listApplicationsEnriched).toHaveBeenCalledTimes(1);
  });

  it('warms Home, Financials, and Memory query keys with provider-matching shapes', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    prefetchV8WorkspacePage(qc, 'np-1', 'home');
    prefetchV8WorkspacePage(qc, 'np-1', 'finances');
    prefetchV8WorkspacePage(qc, 'np-1', 'memory');

    await vi.waitFor(() => {
      expect(qc.getQueryData(['home', 'card-grid', 'my-tasks', 'np-1'])).toEqual([{ id: 'my-1' }]);
      expect(qc.getQueryData(queryKeys.financials.accounts('np-1'))).toEqual([
        { id: 'acct-1', is_active: true },
      ]);
      expect(qc.getQueryData(queryKeys.financials.plaid('np-1'))).toEqual({
        connections: [{ id: 'pc-1' }],
        accounts: [{ id: 'pa-1' }],
      });
      expect(qc.getQueryData(['workspace', 'np-1', 'memory', 'programs'])).toEqual([
        { name: 'After School', status: 'active', updatedAt: '2026-10-01' },
      ]);
    });
  });

  it('schedules idle prefetch for the remaining primary V8 pages and skips the active tab', () => {
    vi.useFakeTimers();
    try {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      scheduleIdleV8Prefetch(qc, 'np-1', 'grants:timeline');
      expect(apiMocks.loadLayout).not.toHaveBeenCalled();

      vi.advanceTimersByTime(350);

      const loadedTabs = apiMocks.loadLayout.mock.calls.map((call) => call[1]);
      expect(loadedTabs).toEqual(['home', 'financials', 'donors', 'programs']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips speculative idle prefetch under WebDriver automation so parallel captures do not stampede', () => {
    vi.useFakeTimers();
    const prevDescriptor = Object.getOwnPropertyDescriptor(window.navigator, 'webdriver');
    Object.defineProperty(window.navigator, 'webdriver', { value: true, configurable: true });
    try {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      scheduleIdleV8Prefetch(qc, 'np-1', 'home');
      vi.advanceTimersByTime(2000);
      expect(apiMocks.loadLayout).not.toHaveBeenCalled();
    } finally {
      if (prevDescriptor) {
        Object.defineProperty(window.navigator, 'webdriver', prevDescriptor);
      } else {
        delete (window.navigator as { webdriver?: boolean }).webdriver;
      }
      vi.useRealTimers();
    }
  });
});
