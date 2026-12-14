import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useAgentTaskLedger } from './useAgentTaskLedger';

const h = vi.hoisted(() => ({
  workItems: {
    rows: [] as unknown[],
    error: null as Error | null,
  },
  jobs: {
    rows: [] as unknown[],
    error: null as Error | null,
  },
  listAgentWorkItems: vi.fn(),
  listAgentJobs: vi.fn(),
}));

vi.mock('@api', () => ({
  agentTaskFeed: {
    listAgentWorkItems: h.listAgentWorkItems,
    listAgentJobs: h.listAgentJobs,
  },
  // These cases are about fetching and grouping, not about dead drafts, so
  // every draft here is runnable. `agentTaskLedger.test.ts` owns the other half.
  assistantActions: { canExecuteWorkItemDraft: () => true },
}));

const pendingWorkItem = {
  approval_route: {},
  approved_at: null,
  approved_by: null,
  assigned_to: null,
  assistant_key: 'grants',
  capability_key: 'grant_submit',
  conversation_id: null,
  created_at: '2026-07-22T10:00:00Z',
  description: null,
  draft_action: {},
  entity_version: 1,
  executed_at: null,
  id: 'wi-1',
  nonprofit_id: 'org-1',
  priority: 'normal',
  rejected_at: null,
  requested_by: null,
  resolution_note: null,
  status: 'pending_approval',
  task_id: null,
  title: 'Submit Acme application',
  trace: {},
  updated_at: '2026-07-22T10:05:00Z',
};

const processingJob = {
  created_at: '2026-07-22T09:00:00Z',
  id: 'job-1',
  job_type: 'grant_discovery_scan',
  nonprofit_id: 'org-1',
  payload: {},
  result: null,
  status: 'processing',
  updated_at: '2026-07-22T09:30:00Z',
  user_id: 'user-1',
};

function makeClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function wrapperFor(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe('useAgentTaskLedger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.workItems.rows = [];
    h.workItems.error = null;
    h.jobs.rows = [];
    h.jobs.error = null;
    h.listAgentWorkItems.mockImplementation(async () => ({
      data: h.workItems.rows,
      error: h.workItems.error,
    }));
    h.listAgentJobs.mockImplementation(async () => ({
      data: h.jobs.rows,
      error: h.jobs.error,
    }));
  });

  it('derives grouped records from both feeds', async () => {
    h.workItems.rows = [pendingWorkItem];
    h.jobs.rows = [processingJob];
    const client = makeClient();

    const { result } = renderHook(() => useAgentTaskLedger('org-1', true), {
      wrapper: wrapperFor(client),
    });

    await waitFor(() => expect(result.current.records).toHaveLength(2));
    expect(result.current.needsApproval.map((r) => r.id)).toEqual(['work_item:wi-1']);
    expect(result.current.running.map((r) => r.id)).toEqual(['job:job-1']);
    expect(result.current.recent).toHaveLength(0);
    expect(result.current.needsApproval[0].canDecide).toBe(true);
  });

  it('registers queries under the workspace realtime bus key prefix', async () => {
    const client = makeClient();
    renderHook(() => useAgentTaskLedger('org-1', false), { wrapper: wrapperFor(client) });

    await waitFor(() => expect(h.listAgentWorkItems).toHaveBeenCalled());
    const cache = client.getQueryCache();
    expect(cache.findAll({ queryKey: ['workspace', 'org-1', 'philWorkItems'] })).toHaveLength(1);
    expect(cache.findAll({ queryKey: ['workspace', 'org-1', 'philJobs'] })).toHaveLength(1);
  });

  it('refetches when the workspace bus invalidates the key prefix', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useAgentTaskLedger('org-1', false), {
      wrapper: wrapperFor(client),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.records).toHaveLength(0);

    h.jobs.rows = [processingJob];
    await client.invalidateQueries({ queryKey: ['workspace', 'org-1', 'philJobs'] });

    await waitFor(() => expect(result.current.running).toHaveLength(1));
    expect(h.listAgentJobs.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('surfaces a feed error as the hook error state, never as an empty success', async () => {
    h.workItems.error = new Error('permission denied');
    const client = makeClient();
    const { result } = renderHook(() => useAgentTaskLedger('org-1', false), {
      wrapper: wrapperFor(client),
    });
    await waitFor(() => expect(result.current.error).toBe(true));
  });

  it('stays idle without a nonprofit id', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useAgentTaskLedger('', false), {
      wrapper: wrapperFor(client),
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.records).toHaveLength(0);
    expect(h.listAgentWorkItems).not.toHaveBeenCalled();
  });
});
