import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDonorContext } from './useDonorContext';

const h = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  loading: false,
  profile: null as Record<string, unknown> | null,
  profileLoading: false,
  queryDonations: vi.fn(),
}));

vi.mock('@api', () => ({
  financialsApi: { queryDonations: h.queryDonations },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: h.user, loading: h.loading }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: h.profile, profileLoading: h.profileLoading }),
}));

interface ProbeChain {
  calls: Array<{ method: string; args: unknown[] }>;
  select: (...args: unknown[]) => ProbeChain;
  eq: (...args: unknown[]) => ProbeChain;
  limit: (...args: unknown[]) => ProbeChain;
}

const makeChain = (): ProbeChain => {
  const chain: ProbeChain = {
    calls: [],
    select: (...args: unknown[]) => {
      chain.calls.push({ method: 'select', args });
      return chain;
    },
    eq: (...args: unknown[]) => {
      chain.calls.push({ method: 'eq', args });
      return chain;
    },
    limit: (...args: unknown[]) => {
      chain.calls.push({ method: 'limit', args });
      return chain;
    },
  };
  return chain;
};

describe('useDonorContext', () => {
  let chain: ProbeChain;

  beforeEach(() => {
    h.user = { id: 'user-1' };
    h.loading = false;
    h.profile = null;
    h.profileLoading = false;
    chain = makeChain();
    h.queryDonations
      .mockReset()
      .mockImplementation(async (builder: (q: ProbeChain) => ProbeChain) => {
        builder(chain);
        return { data: [], error: null };
      });
  });

  it('resolves donor from profile signals without querying', async () => {
    h.profile = { user_type: 'donor' };

    const { result } = renderHook(() => useDonorContext());

    expect(result.current.status).toBe('donor');
    await waitFor(() => expect(h.queryDonations).not.toHaveBeenCalled());
  });

  it('resolves donor for account_intent donor without querying', async () => {
    h.profile = { user_type: 'volunteer', account_intent: 'donor' };

    const { result } = renderHook(() => useDonorContext());

    expect(result.current.status).toBe('donor');
    await waitFor(() => expect(h.queryDonations).not.toHaveBeenCalled());
  });

  it('grants donor when the probe finds a completed donation', async () => {
    h.profile = { user_type: 'nonprofit_admin' };
    h.queryDonations.mockImplementation(async (builder: (q: ProbeChain) => ProbeChain) => {
      builder(chain);
      return { data: [{ id: 'd-1' }], error: null };
    });

    const { result } = renderHook(() => useDonorContext());

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('donor'));
    expect(chain.calls).toEqual(
      expect.arrayContaining([
        { method: 'select', args: ['id'] },
        { method: 'eq', args: ['profile_id', 'user-1'] },
        { method: 'eq', args: ['status', 'completed'] },
        { method: 'limit', args: [1] },
      ]),
    );
  });

  it('resolves none with the dashboard redirect for workspace members', async () => {
    h.profile = {
      user_type: 'nonprofit_admin',
      workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-9' },
    };

    const { result } = renderHook(() => useDonorContext());

    await waitFor(() => expect(result.current.status).toBe('none'));
    expect(result.current.redirectPath).toBe('/dashboard/np-9');
  });

  it('resolves none with the map redirect for no-workspace users', async () => {
    h.profile = { user_type: 'volunteer' };

    const { result } = renderHook(() => useDonorContext());

    await waitFor(() => expect(result.current.status).toBe('none'));
    expect(result.current.redirectPath).toBe('/map');
  });

  it('fails closed to none when the probe rejects', async () => {
    h.profile = { user_type: 'nonprofit_admin' };
    h.queryDonations.mockRejectedValue(new Error('network down'));

    const { result } = renderHook(() => useDonorContext());

    await waitFor(() => expect(result.current.status).toBe('none'));
  });

  it('stays loading while auth or profile are resolving (no premature none)', () => {
    h.loading = true;

    const { result } = renderHook(() => useDonorContext());

    expect(result.current.status).toBe('loading');
    expect(h.queryDonations).not.toHaveBeenCalled();
  });
});
