import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AgentTaskRecord } from '@features/agent-tasks';

const reads = vi.hoisted(() => ({
  tasks: vi.fn(),
  activity: vi.fn(),
  applications: vi.fn(),
  invoices: vi.fn(),
  pledges: vi.fn(),
  events: vi.fn(),
  ledger: vi.fn(),
  workspace: vi.fn(),
}));

// The reads are the network seam. The week's fold and every rule above it stay real.
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listMemberTasksAssignedToMe: reads.tasks,
  orgActivityApi: { listOrgActivity: reads.activity },
  grantsApi: { listApplicationsEnriched: reads.applications },
  financialsApi: { listInvoices: reads.invoices },
  listDonorPledges: reads.pledges,
  eventsApi: { listUpcomingForInbox: reads.events },
}));
vi.mock('@features/agent-tasks', () => ({ useAgentTaskLedger: reads.ledger }));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: reads.workspace }));

import {
  HomePageDataProvider,
  HomePageDataValue,
  useHomePageData,
  type HomeLastVisit,
} from './HomePageDataProvider';
import { homePageFixture } from './homePageFixture';

/** Local noon, so the week holds in any time zone. */
const NOW = new Date(2026, 10, 10, 12, 0);
const [APPROVAL, RUNNING, DONE] = ['work_item:w1', 'job:j1', 'job:j2'].map(
  (id) => ({ id }) as AgentTaskRecord,
);
const TASK = { id: 't1', status: 'open', due_date: '2026-11-11', title: 'Sign the lease' };
const ROW = { id: 'r1', occurredAt: '2026-11-10T09:00:00Z', actionName: 'gift.recorded' };
const APP = { id: 'a1', status: 'saved', reminder_date: '2026-11-12', grant_opportunity: null };
const BILL = { id: 'b1', status: 'pending', due_date: '2026-11-13', amount: 4200 };
const EVENT = { id: 'e1', title: 'Board meeting', event_date: '2026-11-14' };
const ok = (data: unknown) => () => Promise.resolve({ data, error: null });
const down = () => Promise.resolve({ data: [], error: { message: 'down' } });
const never = () => new Promise(() => undefined);

const ledgerOf = (over: Record<string, unknown> = {}) => ({
  ...{ needsApproval: [APPROVAL], running: [RUNNING], recent: [DONE], loading: false },
  ...{ error: false, refetch: vi.fn(), ...over },
});
let ledger = ledgerOf();

function renderPage(lastVisit?: HomeLastVisit) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <HomePageDataProvider nonprofitId="np-1" lastVisit={lastVisit} now={NOW}>
        {children}
      </HomePageDataProvider>
    </QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useHomePageData(), { wrapper }) };
}

describe('HomePageDataProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reads.workspace.mockReturnValue({ isAdminOrFounder: true });
    ledger = ledgerOf();
    reads.ledger.mockReturnValue(ledger);
    reads.tasks.mockImplementation(ok([TASK]));
    reads.activity.mockImplementation(ok({ rows: [ROW], nextCursor: { g: 'x', a: null } }));
    reads.applications.mockImplementation(ok([APP]));
    reads.invoices.mockImplementation(ok([BILL]));
    reads.pledges.mockImplementation(ok([]));
    reads.events.mockImplementation(ok([EVENT]));
  });

  it('hands every card one read of each source, and retries them all', async () => {
    const { result, queryClient } = renderPage();
    const states = () => Object.values(result.current.reads).map((read) => read.state);
    await waitFor(() => expect(states().every((state) => state === 'ready')).toBe(true));

    expect(reads.ledger).toHaveBeenCalledWith('np-1', true);
    for (const read of [reads.tasks, reads.applications, reads.invoices, reads.pledges]) {
      expect(read.mock.calls).toEqual([['np-1']]);
    }
    expect(reads.activity).toHaveBeenCalledWith({ nonprofitId: 'np-1', limit: 50 });
    expect(reads.events).toHaveBeenCalledWith('np-1', new Date(2026, 10, 10).toISOString());
    expect(result.current).toMatchObject({
      nonprofitId: 'np-1',
      viewer: { canApprove: true },
      ledger: { approvals: [APPROVAL], running: [RUNNING], recent: [DONE] },
      myTasks: [TASK],
      activity: { rows: [ROW], hasOlder: true },
      lastVisit: { state: 'absent' },
    });
    const ids = result.current.week.items.map((item) => item.id);
    expect(ids).toEqual(['task:t1', 'grant:a1', 'bill:b1', 'event:e1']);
    // The Grants board's own cache entry, filled with the same rows.
    expect(queryClient.getQueryData(['grants', 'applications', 'np-1'])).toEqual([APP]);

    result.current.retry();
    expect(ledger.refetch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(reads.events).toHaveBeenCalledTimes(2));
    for (const read of [reads.tasks, reads.activity, reads.applications, reads.invoices]) {
      expect(read).toHaveBeenCalledTimes(2);
    }
  });

  it('keeps each read failure apart, so one card failing leaves the others standing', async () => {
    reads.ledger.mockReturnValue(ledgerOf({ needsApproval: [], error: true }));
    reads.tasks.mockImplementation(down);
    reads.events.mockImplementation(down);
    const { result } = renderPage();
    await waitFor(() => expect(result.current.reads.events.state).toBe('failed'));
    await waitFor(() => expect(result.current.reads.bills.state).toBe('ready'));

    expect(result.current.reads).toMatchObject({
      ledger: { state: 'failed', error: "Could not read Phil's work." },
      myTasks: { state: 'failed', error: 'Could not read your tasks.' },
      events: { state: 'failed', error: 'Could not read events.' },
      grants: { state: 'ready', error: null },
    });
    expect(result.current.week.items.map((item) => item.id)).toEqual(['grant:a1', 'bill:b1']);
  });

  it('says loading while a read is out, never an empty record', () => {
    reads.ledger.mockReturnValue(ledgerOf({ needsApproval: [], loading: true }));
    for (const read of [reads.tasks, reads.activity, reads.applications, reads.events]) {
      read.mockImplementation(never);
    }
    const { result } = renderPage();
    for (const read of Object.values(result.current.reads)) expect(read.state).toBe('loading');
  });

  it('passes the last visit through, and lets only leadership decide Phil drafts', () => {
    const visit: HomeLastVisit = { state: 'ready', at: '2026-11-09T17:40:00Z' };
    expect(renderPage(visit).result.current.lastVisit).toEqual(visit);
    reads.workspace.mockReturnValue({});
    expect(renderPage().result.current.viewer.canApprove).toBe(false);
    expect(reads.ledger).toHaveBeenLastCalledWith('np-1', false);
  });
});

describe('useHomePageData', () => {
  it('refuses to run outside a provider', () => {
    // React reports the expected throw through jsdom and the console; keep both quiet.
    const swallow = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', swallow);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useHomePageData())).toThrow(/HomePageDataProvider/);
    quiet.mockRestore();
    window.removeEventListener('error', swallow);
  });

  it('reads the fixture variant: every read ready and nothing recorded', () => {
    const fixture = homePageFixture({}, NOW);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <HomePageDataValue value={fixture}>{children}</HomePageDataValue>
    );
    expect(renderHook(() => useHomePageData(), { wrapper }).result.current).toBe(fixture);
    expect(fixture.week).toEqual({ from: '2026-11-10', to: '2026-11-16', items: [] });
    expect(Object.values(fixture.reads).every((read) => read.state === 'ready')).toBe(true);
  });
});
