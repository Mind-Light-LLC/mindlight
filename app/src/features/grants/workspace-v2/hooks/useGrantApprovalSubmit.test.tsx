import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * useGrantApprovalSubmit routes one sign-off through the E1 `recordEvent` path (flag
 * off) or the phil `grant_approval` transport (flag on). These tests mock `@api`
 * and the flag module and assert:
 *   - flag OFF calls the injected `recordEvent` with the byte-for-byte E1 row and does
 *     NOT touch the transport; an empty note maps to null,
 *   - flag ON builds the payload and calls `intelligenceApi.commitGrantApproval` and
 *     does NOT call `recordEvent`; an empty note is omitted from the payload,
 *   - a transport error surfaces via `error` and does NOT fall back to `recordEvent`.
 */

vi.mock('@api', () => ({
  intelligenceApi: {
    commitGrantApproval: vi.fn(),
  },
}));

vi.mock('../grant/review/grantApprovalPhilFlag', () => ({
  isGrantApprovalPhilEnabled: vi.fn(),
}));

import { intelligenceApi } from '@api';
import { isGrantApprovalPhilEnabled } from '../grant/review/grantApprovalPhilFlag';
import { useGrantApprovalSubmit } from './useGrantApprovalSubmit';
import type { SignOffSubmission } from '../grant/review/SignOffControl';

const commitMock = intelligenceApi.commitGrantApproval as unknown as ReturnType<typeof vi.fn>;
const flagMock = isGrantApprovalPhilEnabled as unknown as ReturnType<typeof vi.fn>;

const args = {
  applicationId: 'app-1',
  nonprofitId: 'np-1',
  actorId: 'actor-9',
};

function submission(overrides: Partial<SignOffSubmission> = {}): SignOffSubmission {
  return { reviewerRole: 'grants_lead', decision: 'approved', note: '', ...overrides };
}

describe('useGrantApprovalSubmit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('flag OFF: calls recordEvent with the byte-for-byte E1 row and does not touch the transport', async () => {
    flagMock.mockReturnValue(false);
    const recordEvent = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useGrantApprovalSubmit({ ...args, recordEvent }));

    await act(async () => {
      await result.current.submit(submission({ note: 'ready' }));
    });

    expect(recordEvent).toHaveBeenCalledTimes(1);
    expect(recordEvent).toHaveBeenCalledWith({
      application_id: 'app-1',
      nonprofit_id: 'np-1',
      reviewer_role: 'grants_lead',
      decision: 'approved',
      note: 'ready',
      actor_id: 'actor-9',
    });
    expect(commitMock).not.toHaveBeenCalled();
    expect(result.current.error).toBeNull();
  });

  it('flag OFF: an empty note maps to null on the E1 row', async () => {
    flagMock.mockReturnValue(false);
    const recordEvent = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useGrantApprovalSubmit({ ...args, recordEvent }));

    await act(async () => {
      await result.current.submit(submission({ note: '' }));
    });

    expect(recordEvent).toHaveBeenCalledWith(expect.objectContaining({ note: null }));
  });

  it('flag ON: builds the payload, calls the transport, and does not call recordEvent', async () => {
    flagMock.mockReturnValue(true);
    commitMock.mockResolvedValue({ data: { recorded: true }, error: null });
    const recordEvent = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useGrantApprovalSubmit({ ...args, recordEvent }));

    await act(async () => {
      await result.current.submit(submission({ note: 'via phil' }));
    });

    expect(commitMock).toHaveBeenCalledTimes(1);
    expect(commitMock).toHaveBeenCalledWith({
      applicationId: 'app-1',
      nonprofitId: 'np-1',
      reviewerRole: 'grants_lead',
      decision: 'approved',
      note: 'via phil',
    });
    expect(recordEvent).not.toHaveBeenCalled();
    expect(result.current.error).toBeNull();
  });

  it('flag ON: an empty note is omitted from the payload', async () => {
    flagMock.mockReturnValue(true);
    commitMock.mockResolvedValue({ data: {}, error: null });
    const recordEvent = vi.fn();
    const { result } = renderHook(() => useGrantApprovalSubmit({ ...args, recordEvent }));

    await act(async () => {
      await result.current.submit(submission({ note: '   ' }));
    });

    const payload = commitMock.mock.calls[0][0] as Record<string, unknown>;
    expect('note' in payload).toBe(false);
  });

  it('flag ON: a transport error surfaces and does not fall back to recordEvent', async () => {
    flagMock.mockReturnValue(true);
    commitMock.mockResolvedValue({ data: null, error: new Error('phil unreachable') });
    const recordEvent = vi.fn();
    const { result } = renderHook(() => useGrantApprovalSubmit({ ...args, recordEvent }));

    await act(async () => {
      await result.current.submit(submission());
    });

    await waitFor(() => expect(result.current.error).toBe('phil unreachable'));
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('flag ON: a thrown transport error surfaces and does not fall back to recordEvent', async () => {
    flagMock.mockReturnValue(true);
    commitMock.mockRejectedValue(new Error('network down'));
    const recordEvent = vi.fn();
    const { result } = renderHook(() => useGrantApprovalSubmit({ ...args, recordEvent }));

    await act(async () => {
      await result.current.submit(submission());
    });

    await waitFor(() => expect(result.current.error).toBe('network down'));
    expect(recordEvent).not.toHaveBeenCalled();
  });
});
