import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * The `grant_approval` client transport posts one flat body to the `phil-v3` Edge
 * function via `api.invoke`, mirroring the `api.invoke('phil-v3', { action, ...payload })`
 * convention. These tests mock the client and assert the exact invoke shape (flat
 * fields next to `action: 'grant_approval'`, an omitted note when empty, no actor
 * field) and the passthrough of `{ data, error }`.
 */

vi.mock('@api/client', () => ({
  default: { invoke: vi.fn() },
}));

import api from '@api/client';
import { commitGrantApproval } from './philGrantApproval';

const invokeMock = (api as unknown as { invoke: ReturnType<typeof vi.fn> }).invoke;

describe('commitGrantApproval', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('invokes phil with the flat grant_approval body and a note', async () => {
    invokeMock.mockResolvedValue({ data: { recorded: true }, error: null });

    const result = await commitGrantApproval({
      applicationId: 'app-1',
      nonprofitId: 'np-1',
      reviewerRole: 'grants_lead',
      decision: 'approved',
      note: 'ready',
    });

    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith('phil', {
      action: 'grant_approval',
      applicationId: 'app-1',
      nonprofitId: 'np-1',
      reviewerRole: 'grants_lead',
      decision: 'approved',
      note: 'ready',
    });
    expect(result).toEqual({ data: { recorded: true }, error: null });
  });

  it('omits the note when empty and never sends an actor field', async () => {
    invokeMock.mockResolvedValue({ data: {}, error: null });

    await commitGrantApproval({
      applicationId: 'app-1',
      nonprofitId: 'np-1',
      reviewerRole: 'finance',
      decision: 'rejected',
    });

    const body = invokeMock.mock.calls[0][1] as Record<string, unknown>;
    expect('note' in body).toBe(false);
    expect('actorId' in body).toBe(false);
    expect('actor_id' in body).toBe(false);
  });

  it('passes a transport error through unchanged', async () => {
    const error = new Error('non-2xx');
    invokeMock.mockResolvedValue({ data: null, error });

    const result = await commitGrantApproval({
      applicationId: 'app-1',
      nonprofitId: 'np-1',
      reviewerRole: 'program',
      decision: 'changes_requested',
    });

    expect(result.error).toBe(error);
    expect(result.data).toBeNull();
  });
});
