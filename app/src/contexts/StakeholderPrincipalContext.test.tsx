import React from 'react';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  BilateralWorkspaceGrant,
  PrincipalMembership,
  StakeholderPrincipal,
} from '@api/domains/stakeholderPrincipals';

const supabaseMocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  getSession: vi.fn(async () => ({ data: { session: { access_token: 'session-jwt' } } })),
}));

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    functions: { invoke: supabaseMocks.invoke },
    auth: { getSession: supabaseMocks.getSession },
  },
}));

const apiMocks = vi.hoisted(() => ({
  listMyPrincipalMemberships: vi.fn(),
  listBilateralGrantsForPrincipal: vi.fn(),
  switchDefaultPrincipalMembership: vi.fn(),
}));
vi.mock('@api/domains/stakeholderPrincipals', () => apiMocks);

import { PRINCIPAL_ID_HEADER, api, getPrincipalContext, setPrincipalContext } from '@api/client';
import {
  INERT_STAKEHOLDER_PRINCIPAL,
  StakeholderPrincipalProvider,
  deriveStakeholderScope,
  useStakeholderPrincipal,
} from './StakeholderPrincipalContext';

function principal(
  id: string,
  kind: StakeholderPrincipal['principalKind'],
  linked: string | null,
): StakeholderPrincipal {
  return {
    id,
    principalKind: kind,
    displayName: id,
    slug: null,
    linkedNonprofitId: linked,
    ein: null,
    domain: null,
    metadata: {},
    createdBy: 'u1',
    createdAt: '',
    updatedAt: '',
  };
}
function hat(
  id: string,
  p: StakeholderPrincipal,
  isDefault: boolean,
  roleTier: PrincipalMembership['roleTier'] = 'owner',
): PrincipalMembership {
  return {
    id,
    principalId: p.id,
    userId: 'u1',
    roleTier,
    title: null,
    isDefault,
    status: 'active',
    createdAt: '',
    principal: p,
  };
}
function grant(
  id: string,
  grantor: string,
  grantee: string,
  scopes: string[],
  extra: Partial<BilateralWorkspaceGrant> = {},
): BilateralWorkspaceGrant {
  return {
    id,
    grantorNonprofitId: grantor,
    granteePrincipalId: grantee,
    relationshipKind: 'board_fiduciary',
    grantedScopes: scopes,
    status: 'active',
    expiresAt: null,
    createdBy: null,
    createdAt: '',
    ...extra,
  };
}

const nonprofitP = principal('p-np', 'nonprofit', 'mind-light-test-nonprofit');
const boardP = principal('p-board', 'board', null);
const foundationP = principal('p-foundation', 'foundation', null);
const donorP = principal('p-donor', 'donor', null);

function wrapper({ children }: { children: React.ReactNode }) {
  return <StakeholderPrincipalProvider userId="u1">{children}</StakeholderPrincipalProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  setPrincipalContext(null, null);
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
  supabaseMocks.invoke.mockResolvedValue({ data: { ok: true }, error: null });
  apiMocks.listMyPrincipalMemberships.mockResolvedValue({ data: [], error: null });
  apiMocks.listBilateralGrantsForPrincipal.mockResolvedValue({ data: [], error: null });
  apiMocks.switchDefaultPrincipalMembership.mockResolvedValue({ data: true, error: null });
});

afterEach(() => {
  setPrincipalContext(null, null);
  vi.unstubAllEnvs();
});

describe('deriveStakeholderScope', () => {
  it('targets the linked nonprofit for a nonprofit principal', () => {
    expect(deriveStakeholderScope(nonprofitP, [], null)).toEqual({
      targetNonprofitId: 'mind-light-test-nonprofit',
      workspaceScopeId: 'mind-light-test-nonprofit',
      grantedScopes: [],
    });
  });

  it('falls back to the principal id when there is no nonprofit and no grant', () => {
    expect(deriveStakeholderScope(donorP, [], null)).toEqual({
      targetNonprofitId: null,
      workspaceScopeId: 'p-donor',
      grantedScopes: [],
    });
  });

  it('uses the selected live grant and unions its scopes, ignoring revoked and expired grants', () => {
    const grants = [
      grant('g1', 'np-a', 'p-board', ['board.packet']),
      grant('g2', 'np-b', 'p-board', ['finance.summary']),
      grant('g3', 'np-b', 'p-board', ['grants.read'], { relationshipKind: 'donor_stewardship' }),
      grant('g4', 'np-b', 'p-board', ['secret'], { status: 'revoked' }),
      grant('g5', 'np-b', 'p-board', ['old'], { expiresAt: '2020-01-01T00:00:00Z' }),
    ];
    expect(deriveStakeholderScope(boardP, grants, 'np-b')).toEqual({
      targetNonprofitId: 'np-b',
      workspaceScopeId: 'np-b',
      grantedScopes: ['finance.summary', 'grants.read'],
    });
    expect(deriveStakeholderScope(boardP, grants, null).targetNonprofitId).toBe('np-a');
    expect(deriveStakeholderScope(boardP, grants, 'np-unknown').targetNonprofitId).toBe('np-a');
  });

  it('is null-safe with no principal', () => {
    expect(deriveStakeholderScope(null, [], null)).toEqual({
      targetNonprofitId: null,
      workspaceScopeId: null,
      grantedScopes: [],
    });
  });
});

describe('useStakeholderPrincipal', () => {
  it('returns the inert null-safe value outside the provider', () => {
    const { result } = renderHook(() => useStakeholderPrincipal());
    expect(result.current).toBe(INERT_STAKEHOLDER_PRINCIPAL);
    expect(result.current.workspaceScopeId).toBeNull();
  });

  it('stays inert and makes no request when the flag is off', async () => {
    setPrincipalContext('p-stale', 'board');
    const { result } = renderHook(() => useStakeholderPrincipal(), {
      wrapper: ({ children }) => (
        <StakeholderPrincipalProvider enabled={false}>{children}</StakeholderPrincipalProvider>
      ),
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.workspaceScopeId).toBeNull();
    expect(apiMocks.listMyPrincipalMemberships).not.toHaveBeenCalled();
    expect(getPrincipalContext()).toEqual({ principalId: null, principalKind: null });
  });

  it('loads hats and exposes the default nonprofit hat with its scope', async () => {
    apiMocks.listMyPrincipalMemberships.mockResolvedValue({
      data: [hat('m-np', nonprofitP, true, 'admin'), hat('m-board', boardP, false)],
      error: null,
    });
    const { result } = renderHook(() => useStakeholderPrincipal(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.memberships).toHaveLength(2);
    expect(result.current.principalKind).toBe('nonprofit');
    expect(result.current.activeRoleTier).toBe('admin');
    expect(result.current.targetNonprofitId).toBe('mind-light-test-nonprofit');
    expect(result.current.workspaceScopeId).toBe('mind-light-test-nonprofit');
    expect(apiMocks.listBilateralGrantsForPrincipal).not.toHaveBeenCalled();
    expect(getPrincipalContext()).toEqual({ principalId: 'p-np', principalKind: 'nonprofit' });
  });

  it('switches to a board hat, loads its grants, and synchronizes api principal context', async () => {
    apiMocks.listMyPrincipalMemberships.mockResolvedValue({
      data: [hat('m-np', nonprofitP, true), hat('m-board', boardP, false, 'approver')],
      error: null,
    });
    apiMocks.listBilateralGrantsForPrincipal.mockResolvedValue({
      data: [grant('g1', 'np-oak', 'p-board', ['board.packet', 'finance.summary'])],
      error: null,
    });
    const { result } = renderHook(() => useStakeholderPrincipal(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let ok = false;
    await act(async () => {
      ok = await result.current.switchPrincipal('m-board');
    });
    expect(ok).toBe(true);
    expect(apiMocks.switchDefaultPrincipalMembership).toHaveBeenCalledWith('m-board');
    await waitFor(() => expect(result.current.targetNonprofitId).toBe('np-oak'));
    expect(result.current.principalKind).toBe('board');
    expect(result.current.activeRoleTier).toBe('approver');
    expect(result.current.grantedScopes).toEqual(['board.packet', 'finance.summary']);
    expect(result.current.memberships.find((m) => m.id === 'm-board')?.isDefault).toBe(true);
    expect(apiMocks.listBilateralGrantsForPrincipal).toHaveBeenCalledWith('p-board');
    expect(getPrincipalContext()).toEqual({ principalId: 'p-board', principalKind: 'board' });
  });

  it('clears principal header context on sign-out (userId -> null) and on unmount', async () => {
    apiMocks.listMyPrincipalMemberships.mockResolvedValue({
      data: [hat('m-found', foundationP, true)],
      error: null,
    });
    const { rerender, unmount } = render(
      <StakeholderPrincipalProvider enabled userId="u1">
        <span>child</span>
      </StakeholderPrincipalProvider>,
    );
    await waitFor(() =>
      expect(getPrincipalContext()).toEqual({
        principalId: 'p-foundation',
        principalKind: 'foundation',
      }),
    );

    rerender(
      <StakeholderPrincipalProvider enabled userId={null}>
        <span>child</span>
      </StakeholderPrincipalProvider>,
    );
    await waitFor(() =>
      expect(getPrincipalContext()).toEqual({ principalId: null, principalKind: null }),
    );

    rerender(
      <StakeholderPrincipalProvider enabled userId="u1">
        <span>child</span>
      </StakeholderPrincipalProvider>,
    );
    await waitFor(() =>
      expect(getPrincipalContext()).toEqual({
        principalId: 'p-foundation',
        principalKind: 'foundation',
      }),
    );

    unmount();
    expect(getPrincipalContext()).toEqual({ principalId: null, principalKind: null });
  });

  it('keeps a donor with no nonprofit and no grants on a principal scope, never null', async () => {
    apiMocks.listMyPrincipalMemberships.mockResolvedValue({
      data: [hat('m-donor', donorP, true)],
      error: null,
    });
    const { result } = renderHook(() => useStakeholderPrincipal(), { wrapper });
    await waitFor(() =>
      expect(apiMocks.listBilateralGrantsForPrincipal).toHaveBeenCalledWith('p-donor'),
    );
    expect(result.current.targetNonprofitId).toBeNull();
    expect(result.current.workspaceScopeId).toBe('p-donor');
  });

  it('reverts the hat and restores api principal context when the switch fails', async () => {
    apiMocks.listMyPrincipalMemberships.mockResolvedValue({
      data: [hat('m-np', nonprofitP, true), hat('m-board', boardP, false)],
      error: null,
    });
    apiMocks.switchDefaultPrincipalMembership.mockResolvedValue({
      data: false,
      error: new Error('network down'),
    });
    const { result } = renderHook(() => useStakeholderPrincipal(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let ok = true;
    await act(async () => {
      ok = await result.current.switchPrincipal('m-board');
    });
    expect(ok).toBe(false);
    expect(result.current.principalKind).toBe('nonprofit');
    expect(result.current.error?.message).toBe('network down');
    expect(getPrincipalContext()).toEqual({ principalId: 'p-np', principalKind: 'nonprofit' });
    expect(await result.current.switchPrincipal('m-not-mine')).toBe(false);
  });

  it('renders children and surfaces a load error with empty hats', async () => {
    apiMocks.listMyPrincipalMemberships.mockResolvedValue({
      data: [],
      error: new Error('permission denied'),
    });
    function Probe() {
      const ctx = useStakeholderPrincipal();
      return (
        <span>
          {ctx.isLoading
            ? 'loading'
            : `${ctx.error?.message ?? 'ok'}:${ctx.workspaceScopeId ?? 'none'}`}
        </span>
      );
    }
    render(
      <StakeholderPrincipalProvider userId="u1">
        <Probe />
      </StakeholderPrincipalProvider>,
    );
    expect(await screen.findByText('permission denied:none')).toBeTruthy();
  });

  it('refreshMemberships reloads hats', async () => {
    const { result } = renderHook(() => useStakeholderPrincipal(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    apiMocks.listMyPrincipalMemberships.mockResolvedValue({
      data: [hat('m-donor', donorP, true)],
      error: null,
    });
    await act(async () => {
      await result.current.refreshMemberships();
    });
    expect(result.current.principalKind).toBe('donor');
    expect(apiMocks.listMyPrincipalMemberships).toHaveBeenCalledTimes(2);
  });
});

describe('api principal header propagation', () => {
  it('omits x-ml-principal-id when no principal context is active', async () => {
    setPrincipalContext(null, null);
    await api.invoke('phil', { action: 'chat', nonprofitId: 'np-1', prompt: 'hi' });
    expect(supabaseMocks.invoke).toHaveBeenCalledTimes(1);
    const callOptions = supabaseMocks.invoke.mock.calls[0]?.[1] as {
      headers?: Record<string, string>;
    };
    expect(callOptions.headers?.[PRINCIPAL_ID_HEADER]).toBeUndefined();
  });

  it('attaches x-ml-principal-id on outbound invoke and transport fallback when a principal hat is active', async () => {
    api.setPrincipalContext('p-board-99', 'board');
    await api.invoke('phil', { action: 'chat', nonprofitId: 'np-oak', prompt: 'board summary' });
    expect(supabaseMocks.invoke).toHaveBeenCalledTimes(1);
    const callOptions = supabaseMocks.invoke.mock.calls[0]?.[1] as {
      headers?: Record<string, string>;
    };
    expect(callOptions.headers?.[PRINCIPAL_ID_HEADER]).toBe('p-board-99');

    const fetchSpy = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchSpy);
    supabaseMocks.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        name: 'FunctionsFetchError',
        message: 'Failed to send a request to the Edge Function',
      },
    });

    const fallbackRes = await api.invoke('phil', { action: 'health' });
    expect(fallbackRes).toEqual({ data: { ok: true }, error: null });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const fetchInit = fetchSpy.mock.calls[0]?.[1] as { headers?: Record<string, string> };
    expect(fetchInit.headers?.[PRINCIPAL_ID_HEADER]).toBe('p-board-99');
  });
});
