import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PhilWorkItemRow } from '@api';
import type { PhilAgentTaskDetail } from '@api/domains/agentTasksDetail';
import { useTaskResult } from './useTaskResult';

/**
 * The no-leak rule lives here: the org's work items are read only after the owner-filtered task
 * read returns a row. Pinned with the reads mocked at the `@api` seam.
 */

const ID = '0b7c2c1e-5a3f-4d8e-9a51-2f6b8d1c4e7a';
const ORG = 'np-1';

const mocks = vi.hoisted(() => ({ getDetail: vi.fn(), listWorkItems: vi.fn() }));

vi.mock('@api/domains/agentTasksDetail', () => ({
  agentTaskDetailApi: { getDetail: mocks.getDetail, listWorkItems: mocks.listWorkItems },
}));
vi.mock('@api', () => ({ assistantActions: { canExecuteWorkItemDraft: () => true } }));

function task(over: Partial<PhilAgentTaskDetail> = {}): PhilAgentTaskDetail {
  return {
    id: ID,
    threadId: null,
    title: 'Clean up volunteers',
    kind: 'cleanup',
    status: 'done',
    stepsTotal: 1,
    stepsDone: 1,
    etaSeconds: null,
    notifyChannels: ['inbox'],
    resultSummary: null,
    needsReviewCount: 1,
    stopRequestedAt: null,
    startedAt: '2026-12-09T17:42:00.000Z',
    finishedAt: '2026-12-09T17:47:00.000Z',
    createdAt: '2026-12-09T17:41:30.000Z',
    updatedAt: '2026-12-09T17:47:00.000Z',
    instructions: 'Merge duplicate volunteers.',
    steps: [{ index: 0, summary: 'Found one duplicate.' }],
    workItemIds: ['wi-1'],
    endReason: null,
    ...over,
  };
}

function row(): PhilWorkItemRow {
  return {
    id: 'wi-1',
    nonprofit_id: ORG,
    status: 'pending_approval',
    title: 'Merge Ana Ruiz',
    description: null,
    capability_key: 'volunteer-merge',
    assistant_key: 'phil',
    conversation_id: null,
    created_at: '2026-12-09T17:46:00.000Z',
    updated_at: '2026-12-09T17:46:00.000Z',
    executed_at: null,
    rejected_at: null,
    entity_version: 2,
    draft_action: {},
    approval_route: { origin: `agent:${ID}` },
    requested_by: null,
  } as PhilWorkItemRow;
}

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  mocks.getDetail.mockReset().mockResolvedValue({ data: task(), error: null });
  mocks.listWorkItems.mockReset().mockResolvedValue({ data: [row()], error: null });
});

describe('useTaskResult', () => {
  it('reads nothing while disabled or without a task id', async () => {
    renderHook(() => useTaskResult(ID, ORG, true, false), { wrapper });
    renderHook(() => useTaskResult(null, ORG, true, true), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.getDetail).not.toHaveBeenCalled();
    expect(mocks.listWorkItems).not.toHaveBeenCalled();
  });

  it('reads the task, then its staged items, and builds decidable records', async () => {
    const { result } = renderHook(() => useTaskResult(ID, ORG, true, true), { wrapper });
    await waitFor(() => expect(result.current.records).toHaveLength(1));
    expect(mocks.getDetail).toHaveBeenCalledWith(ID);
    expect(mocks.listWorkItems).toHaveBeenCalledWith(ORG, ID);
    expect(result.current.task?.id).toBe(ID);
    expect(result.current.notFound).toBe(false);
    expect(result.current.records[0].sourceRowId).toBe('wi-1');
    expect(result.current.records[0].canDecide).toBe(true);
  });

  it('a viewer who cannot approve gets records they cannot decide', async () => {
    const { result } = renderHook(() => useTaskResult(ID, ORG, false, true), { wrapper });
    await waitFor(() => expect(result.current.records).toHaveLength(1));
    expect(result.current.records[0].canDecide).toBe(false);
  });

  it('a task that is not the viewer reads as not found and never reads work items', async () => {
    mocks.getDetail.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useTaskResult(ID, ORG, true, true), { wrapper });
    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(result.current.task).toBeNull();
    expect(result.current.records).toEqual([]);
    expect(mocks.listWorkItems).not.toHaveBeenCalled();
  });

  it('reports a failed task read as an error, not as not found', async () => {
    mocks.getDetail.mockResolvedValue({ data: null, error: new Error('boom') });
    const { result } = renderHook(() => useTaskResult(ID, ORG, true, true), { wrapper });
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.notFound).toBe(false);
    expect(mocks.listWorkItems).not.toHaveBeenCalled();
  });

  it('reports a failed work-item read separately from the task', async () => {
    mocks.listWorkItems.mockResolvedValue({ data: [], error: new Error('boom') });
    const { result } = renderHook(() => useTaskResult(ID, ORG, true, true), { wrapper });
    await waitFor(() => expect(result.current.itemsError).toBe(true));
    expect(result.current.task?.id).toBe(ID);
    expect(result.current.error).toBe(false);
  });
});
