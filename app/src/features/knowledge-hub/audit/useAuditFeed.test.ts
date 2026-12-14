import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

vi.mock('@api', () => ({
  orgActivityApi: {
    listOrgActivity: vi.fn(async () => ({ data: { rows: [], nextCursor: null }, error: null })),
  },
}));

import { useAuditFeed, type AuditFeedFilter } from './useAuditFeed';
import type { OrgActivityRow } from '@api';

function makeRow(id: string): OrgActivityRow {
  return {
    id,
    source: 'audit',
    occurredAt: '2026-07-01T00:00:00Z',
    actionName: 'grant_submit',
    targetType: null,
    targetId: null,
    status: null,
    capabilityKey: null,
    actor: null,
    isAgent: false,
  };
}

describe('useAuditFeed', () => {
  it('loads the first page, threads the cursor on loadMore, and ends the feed', async () => {
    const listOrgActivity = vi
      .fn()
      .mockResolvedValueOnce({
        data: { rows: [makeRow('r1'), makeRow('r2')], nextCursor: { g: null, a: 'c1' } },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { rows: [makeRow('r3')], nextCursor: null },
        error: null,
      });

    const { result } = renderHook(() =>
      useAuditFeed({
        isOpen: true,
        nonprofitId: 'org-1',
        filter: 'all',
        reader: { listOrgActivity },
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows.map((row) => row.id)).toEqual(['r1', 'r2']);
    expect(result.current.hasMore).toBe(true);
    expect(listOrgActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        cursor: null,
        scope: 'all',
        pendingOnly: false,
      }),
    );

    await act(async () => {
      await result.current.loadMore();
    });
    expect(listOrgActivity).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: { g: null, a: 'c1' } }),
    );
    expect(result.current.rows.map((row) => row.id)).toEqual(['r1', 'r2', 'r3']);
    expect(result.current.hasMore).toBe(false);

    // End of feed: loadMore is a no-op without a cursor.
    await act(async () => {
      await result.current.loadMore();
    });
    expect(listOrgActivity).toHaveBeenCalledTimes(2);
  });

  it('resets the cursor and rows when the filter changes', async () => {
    const listOrgActivity = vi.fn(async () => ({
      data: { rows: [makeRow('r1')], nextCursor: { g: 'x', a: null } },
      error: null,
    }));
    const { result, rerender } = renderHook(
      ({ filter }: { filter: AuditFeedFilter }) =>
        useAuditFeed({ isOpen: true, nonprofitId: 'org-1', filter, reader: { listOrgActivity } }),
      { initialProps: { filter: 'all' as AuditFeedFilter } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ filter: 'pending' });
    await waitFor(() =>
      expect(listOrgActivity).toHaveBeenLastCalledWith(
        expect.objectContaining({ pendingOnly: true, cursor: null }),
      ),
    );

    rerender({ filter: 'mine' });
    await waitFor(() =>
      expect(listOrgActivity).toHaveBeenLastCalledWith(
        expect.objectContaining({ scope: 'mine', cursor: null }),
      ),
    );
  });

  it('surfaces errors and clears rows', async () => {
    const listOrgActivity = vi.fn(async () => ({ data: null, error: new Error('Forbidden') }));
    const { result } = renderHook(() =>
      useAuditFeed({
        isOpen: true,
        nonprofitId: 'org-1',
        filter: 'all',
        reader: { listOrgActivity },
      }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Forbidden');
    expect(result.current.rows).toEqual([]);
    expect(result.current.hasMore).toBe(false);
  });

  it('does not fetch while closed or without a nonprofit id', () => {
    const listOrgActivity = vi.fn();
    renderHook(() =>
      useAuditFeed({
        isOpen: false,
        nonprofitId: 'org-1',
        filter: 'all',
        reader: { listOrgActivity },
      }),
    );
    renderHook(() =>
      useAuditFeed({
        isOpen: true,
        nonprofitId: undefined,
        filter: 'all',
        reader: { listOrgActivity },
      }),
    );
    expect(listOrgActivity).not.toHaveBeenCalled();
  });
});
