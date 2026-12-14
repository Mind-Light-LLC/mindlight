import { beforeEach, describe, expect, it, vi } from 'vitest';
import { intelligenceApiAgentActivityMethods, parseAgentActivityPage } from './agentActivity';

const invokePhilAction = vi.hoisted(() => vi.fn());

vi.mock('./philInvoke', () => ({ invokePhilAction }));

const read = {
  kind: 'read',
  id: 'a1',
  at: '2026-10-06T12:00:00Z',
  capability: 'grant-summary',
  outcome: 'ok',
  actingPersonId: 'person-1',
  actingPersonName: 'Ana Rivera',
};

const proposal = {
  kind: 'proposal',
  id: 'w1',
  at: '2026-10-06T10:00:00Z',
  title: 'Update the award deadline',
  status: 'pending_approval',
  actingPersonId: 'person-1',
  actingPersonName: null,
};

describe('agent activity API', () => {
  beforeEach(() => {
    invokePhilAction.mockReset();
  });

  it('asks phil-ops for one key, sending the cursor and limit only when given', async () => {
    invokePhilAction.mockResolvedValue({
      data: { keyId: 'key-1', entries: [read, proposal], nextCursor: null },
      error: null,
    });
    const api = intelligenceApiAgentActivityMethods();
    const first = await api.listAgentActivity({ nonprofitId: 'org-1', keyId: 'key-1' });
    expect(invokePhilAction).toHaveBeenLastCalledWith('agent-activity-list', {
      nonprofitId: 'org-1',
      keyId: 'key-1',
    });
    expect(first.error).toBeNull();
    expect(first.data?.entries.map((entry) => entry.kind)).toEqual(['read', 'proposal']);

    await api.listAgentActivity({
      nonprofitId: 'org-1',
      keyId: 'key-1',
      cursor: '2026-10-06T10:00:00Z',
      limit: 10,
    });
    expect(invokePhilAction).toHaveBeenLastCalledWith('agent-activity-list', {
      nonprofitId: 'org-1',
      keyId: 'key-1',
      cursor: '2026-10-06T10:00:00Z',
      limit: 10,
    });
  });

  it('passes a refusal through unchanged', async () => {
    const refusal = new Error('Your role does not allow this Phil operator action.');
    invokePhilAction.mockResolvedValue({ data: null, error: refusal });
    const result = await intelligenceApiAgentActivityMethods().listAgentActivity({
      nonprofitId: 'org-1',
      keyId: 'key-1',
    });
    expect(result).toEqual({ data: null, error: refusal });
  });

  it('never reads a malformed answer as an empty or partial history', async () => {
    invokePhilAction.mockResolvedValue({
      data: { keyId: 'key-1', entries: [read, { kind: 'read', id: 'x' }], nextCursor: null },
      error: null,
    });
    const result = await intelligenceApiAgentActivityMethods().listAgentActivity({
      nonprofitId: 'org-1',
      keyId: 'key-1',
    });
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/incomplete/);
    expect(parseAgentActivityPage({ keyId: 'k', entries: [], nextCursor: 5 })).toBeNull();
    expect(parseAgentActivityPage(null)).toBeNull();
  });
});
