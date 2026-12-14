import { describe, expect, it, vi, beforeEach } from 'vitest';

const invokePhilAction = vi.fn();

vi.mock('./intelligence/philInvoke', () => ({
  invokePhilAction: (...args: unknown[]) => invokePhilAction(...args),
}));

import { orgActivityApi } from './orgActivity';

const row = {
  id: 'g-1',
  source: 'governance' as const,
  occurredAt: '2026-07-01T00:00:00Z',
  actionName: 'work_item_approve',
  targetType: 'phil_work_items',
  targetId: 'wi-1',
  status: 'executed',
  capabilityKey: 'grants.apply',
  actor: null,
  isAgent: false,
};

describe('orgActivityApi', () => {
  beforeEach(() => {
    invokePhilAction.mockReset();
  });

  it('shapes the list request body with defaults', async () => {
    invokePhilAction.mockResolvedValue({ data: { rows: [row], nextCursor: null }, error: null });
    const result = await orgActivityApi.listOrgActivity({ nonprofitId: 'org-1' });
    expect(invokePhilAction).toHaveBeenCalledWith('org-activity-list', {
      nonprofitId: 'org-1',
      limit: undefined,
      cursor: null,
      scope: 'all',
      pendingOnly: false,
    });
    expect(result.data?.rows).toEqual([row]);
    expect(result.data?.nextCursor).toBeNull();
    expect(result.error).toBeNull();
  });

  it('threads cursor, scope, and pendingOnly through the list body', async () => {
    invokePhilAction.mockResolvedValue({ data: { rows: [], nextCursor: null }, error: null });
    await orgActivityApi.listOrgActivity({
      nonprofitId: 'org-1',
      limit: 50,
      cursor: { g: '2026-06-01', a: null },
      scope: 'mine',
      pendingOnly: true,
    });
    expect(invokePhilAction).toHaveBeenCalledWith('org-activity-list', {
      nonprofitId: 'org-1',
      limit: 50,
      cursor: { g: '2026-06-01', a: null },
      scope: 'mine',
      pendingOnly: true,
    });
  });

  it('normalizes a malformed list payload to an empty page', async () => {
    invokePhilAction.mockResolvedValue({ data: { unexpected: true }, error: null });
    const result = await orgActivityApi.listOrgActivity({ nonprofitId: 'org-1' });
    expect(result.data).toEqual({ rows: [], nextCursor: null });
  });

  it('passes list errors through as Error instances', async () => {
    invokePhilAction.mockResolvedValue({ data: null, error: { message: 'Forbidden' } });
    const result = await orgActivityApi.listOrgActivity({ nonprofitId: 'org-1' });
    expect(result.data).toBeNull();
    expect(result.error?.message).toBe('Forbidden');
  });

  it('shapes the detail request and returns the typed envelope', async () => {
    const detail = { row, output: { kind: 'none' as const } };
    invokePhilAction.mockResolvedValue({ data: detail, error: null });
    const result = await orgActivityApi.getOrgActivityDetail({
      nonprofitId: 'org-1',
      source: 'governance',
      id: 'g-1',
    });
    expect(invokePhilAction).toHaveBeenCalledWith('org-activity-detail', {
      nonprofitId: 'org-1',
      source: 'governance',
      id: 'g-1',
    });
    expect(result.data).toEqual(detail);
  });

  it('rejects a malformed detail payload', async () => {
    invokePhilAction.mockResolvedValue({ data: { nope: true }, error: null });
    const result = await orgActivityApi.getOrgActivityDetail({
      nonprofitId: 'org-1',
      source: 'audit',
      id: 'a-1',
    });
    expect(result.data).toBeNull();
    expect(result.error?.message).toBe('Malformed activity detail response.');
  });
});
