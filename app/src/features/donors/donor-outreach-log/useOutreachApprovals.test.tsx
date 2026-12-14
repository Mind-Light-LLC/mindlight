import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { COMMS_CAPABILITY_KEY } from './outreachModel';

const listWorkItems = vi.fn();
const rejectWorkItem = vi.fn();

vi.mock('@api', () => ({
  intelligenceApi: { listWorkItems: (...a: unknown[]) => listWorkItems(...a) },
  assistantActions: {
    rejectWorkItem: (...a: unknown[]) => rejectWorkItem(...a),
  },
}));

import { useOutreachApprovals } from './useOutreachApprovals';

const PENDING_ROW = {
  id: 'wi-1',
  capability_key: COMMS_CAPABILITY_KEY,
  assistant_key: 'stewardship',
  title: 'stewardship send: stewardship send',
  entity_version: 2,
  created_at: '2026-07-09T12:00:00.000Z',
  status: 'pending_approval',
  draft_action: {
    actionName: 'stewardship-send',
    payload: { to: 'ada@example.org', subject: 'Thank you, Ada', body: 'Grateful.' },
  },
};

function pendingRow(overrides: Record<string, unknown> = {}) {
  return { ...PENDING_ROW, ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  listWorkItems.mockResolvedValue({ data: [], error: null });
  rejectWorkItem.mockResolvedValue({ data: null, error: null });
});

describe('useOutreachApprovals — reject (the governed dismiss path)', () => {
  it('removes the item and shows the success notice when the server accepts the dismissal', async () => {
    listWorkItems.mockResolvedValue({ data: [pendingRow()], error: null });
    rejectWorkItem.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useOutreachApprovals('np-1', 'u-1'));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    const item = result.current.items[0];

    await act(async () => {
      await result.current.reject(item);
    });

    expect(rejectWorkItem).toHaveBeenCalledWith('wi-1', { expectedEntityVersion: 2 });
    expect(result.current.items).toEqual([]);
    expect(result.current.notice).toBe('Draft dismissed. Nothing was sent.');
    expect(result.current.busyId).toBeNull();
  });

  it('keeps the draft and shows the failure notice when the server rejects dismissal (regression: ignored error envelope)', async () => {
    listWorkItems.mockResolvedValue({ data: [pendingRow()], error: null });
    rejectWorkItem.mockResolvedValue({
      data: null,
      error: new Error('This record changed since you loaded it. Refresh and try again.'),
    });
    const { result } = renderHook(() => useOutreachApprovals('np-1', 'u-1'));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    const originalItem = result.current.items[0];

    await act(async () => {
      await result.current.reject(originalItem);
    });

    expect(rejectWorkItem).toHaveBeenCalledWith('wi-1', { expectedEntityVersion: 2 });
    // The draft must NOT vanish — the server refused the dismissal.
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].id).toBe('wi-1');
    expect(result.current.notice).toBe('Could not dismiss that draft.');
    expect(result.current.busyId).toBeNull();
  });

  it('treats an error object (not just an Error instance) as failure', async () => {
    listWorkItems.mockResolvedValue({ data: [pendingRow()], error: null });
    // Older API shapes / non-Error rejections still carry an `error` field.
    rejectWorkItem.mockResolvedValue({ data: null, error: { message: 'stale' } });
    const { result } = renderHook(() => useOutreachApprovals('np-1', 'u-1'));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    await act(async () => {
      await result.current.reject(result.current.items[0]);
    });
    expect(result.current.items).toHaveLength(1);
    expect(result.current.notice).toBe('Could not dismiss that draft.');
    expect(result.current.busyId).toBeNull();
  });

  it('passes expectedEntityVersion: null through when the draft has no version token', async () => {
    listWorkItems.mockResolvedValue({ data: [pendingRow({ entity_version: null })], error: null });
    rejectWorkItem.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useOutreachApprovals('np-1', 'u-1'));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    await act(async () => {
      await result.current.reject(result.current.items[0]);
    });
    expect(rejectWorkItem).toHaveBeenCalledWith('wi-1', { expectedEntityVersion: null });
    expect(result.current.items).toEqual([]);
    expect(result.current.notice).toBe('Draft dismissed. Nothing was sent.');
  });

  it('keeps the draft and shows the failure notice when rejectWorkItem throws (defensive catch)', async () => {
    listWorkItems.mockResolvedValue({ data: [pendingRow()], error: null });
    rejectWorkItem.mockRejectedValue(new Error('transport blew up'));
    const { result } = renderHook(() => useOutreachApprovals('np-1', 'u-1'));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    await act(async () => {
      await result.current.reject(result.current.items[0]);
    });
    expect(result.current.items).toHaveLength(1);
    expect(result.current.notice).toBe('Could not dismiss that draft.');
    expect(result.current.busyId).toBeNull();
  });

  it('ignores a second reject while one is in flight (busy re-entrancy guard)', async () => {
    listWorkItems.mockResolvedValue({ data: [pendingRow()], error: null });
    const { result } = renderHook(() => useOutreachApprovals('np-1', 'u-1'));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    const item = result.current.items[0];

    let resolveFirst!: (v: { data: null; error: null }) => void;
    rejectWorkItem.mockReturnValueOnce(
      new Promise((r) => {
        resolveFirst = r;
      }),
    );

    let firstCall!: Promise<void>;
    await act(async () => {
      firstCall = result.current.reject(item);
    });
    await waitFor(() => expect(result.current.busyId).toBe('wi-1'));

    await act(async () => {
      await result.current.reject(item);
    });
    // The guarded second call never reached the API.
    expect(rejectWorkItem).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirst({ data: null, error: null });
      await firstCall;
    });
    await waitFor(() => expect(result.current.busyId).toBeNull());
    expect(result.current.items).toEqual([]);
  });
});
