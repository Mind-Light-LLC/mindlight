import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFollowedNonprofitIds } from './useFollowedNonprofitIds';

const h = vi.hoisted(() => ({
  getSavedNonprofits: vi.fn(),
}));

vi.mock('@api', () => ({
  impactApi: { getSavedNonprofits: h.getSavedNonprofits },
}));

describe('useFollowedNonprofitIds', () => {
  beforeEach(() => {
    h.getSavedNonprofits.mockReset();
    h.getSavedNonprofits.mockResolvedValue({ data: [], error: null });
  });

  it('returns the stable empty set and never fetches when disabled', () => {
    const { result, rerender } = renderHook(() =>
      useFollowedNonprofitIds({ profileId: 'user-1', enabled: false }),
    );
    const first = result.current;
    expect(first.size).toBe(0);
    rerender();
    expect(result.current).toBe(first);
    expect(h.getSavedNonprofits).not.toHaveBeenCalled();
  });

  it('returns the empty set and never fetches with a null profileId', () => {
    const { result } = renderHook(() =>
      useFollowedNonprofitIds({ profileId: null, enabled: true }),
    );
    expect(result.current.size).toBe(0);
    expect(h.getSavedNonprofits).not.toHaveBeenCalled();
  });

  it('maps saved rows to a set of nonprofit ids when enabled', async () => {
    h.getSavedNonprofits.mockResolvedValue({
      data: [{ nonprofit_id: 'org-1' }, { nonprofit_id: 'org-2' }, { nonprofit_id: null }, {}],
      error: null,
    });
    const { result } = renderHook(() =>
      useFollowedNonprofitIds({ profileId: 'user-1', enabled: true }),
    );
    await waitFor(() => expect(result.current.size).toBe(2));
    expect(result.current.has('org-1')).toBe(true);
    expect(result.current.has('org-2')).toBe(true);
    expect(h.getSavedNonprofits).toHaveBeenCalledWith('user-1');
  });

  it('refetches when the favoritesUpdated window event fires', async () => {
    h.getSavedNonprofits.mockResolvedValueOnce({
      data: [{ nonprofit_id: 'org-1' }],
      error: null,
    });
    const { result } = renderHook(() =>
      useFollowedNonprofitIds({ profileId: 'user-1', enabled: true }),
    );
    await waitFor(() => expect(result.current.has('org-1')).toBe(true));

    h.getSavedNonprofits.mockResolvedValueOnce({
      data: [{ nonprofit_id: 'org-1' }, { nonprofit_id: 'org-9' }],
      error: null,
    });
    act(() => {
      window.dispatchEvent(new Event('favoritesUpdated'));
    });
    await waitFor(() => expect(result.current.has('org-9')).toBe(true));
    expect(h.getSavedNonprofits).toHaveBeenCalledTimes(2);
  });

  it('degrades to the empty set on API error without throwing', async () => {
    h.getSavedNonprofits.mockResolvedValue({ data: null, error: new Error('rls denied') });
    const { result } = renderHook(() =>
      useFollowedNonprofitIds({ profileId: 'user-1', enabled: true }),
    );
    await waitFor(() => expect(h.getSavedNonprofits).toHaveBeenCalled());
    expect(result.current.size).toBe(0);
  });

  it('degrades to the empty set on a rejected fetch without throwing', async () => {
    h.getSavedNonprofits.mockRejectedValue(new Error('network down'));
    const { result } = renderHook(() =>
      useFollowedNonprofitIds({ profileId: 'user-1', enabled: true }),
    );
    await waitFor(() => expect(h.getSavedNonprofits).toHaveBeenCalled());
    expect(result.current.size).toBe(0);
  });
});
