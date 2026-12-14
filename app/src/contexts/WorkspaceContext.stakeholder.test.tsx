import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  BilateralWorkspaceGrant,
  PrincipalMembership,
  StakeholderPrincipal,
} from '@api/domains/stakeholderPrincipals';
import { INTERNAL_PREVIEW_STORAGE_KEY } from '@features/feature-flags';

const authMock = vi.hoisted(() => ({
  user: { id: 'u-stakeholder', email: 'partner@foundation.org' } as {
    id: string;
    email?: string;
  } | null,
}));

const profileMock = vi.hoisted(() => ({
  profile: {
    id: 'u-stakeholder',
    user_type: 'donor',
    nonprofit_id: null,
    capabilities: [] as string[],
  } as Record<string, unknown> | null,
}));

const principalApiMocks = vi.hoisted(() => ({
  listMyPrincipalMemberships: vi.fn(),
  listBilateralGrantsForPrincipal: vi.fn(),
  switchDefaultPrincipalMembership: vi.fn(),
}));

const listOrgFlagsMock = vi.hoisted(() => vi.fn());

vi.mock('./AuthContext', () => ({
  useAuth: () => ({ user: authMock.user }),
}));

vi.mock('./UserProfileContext', () => ({
  useProfile: () => ({ profile: profileMock.profile }),
}));

vi.mock('@api/domains/stakeholderPrincipals', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api/domains/stakeholderPrincipals')>()),
  ...principalApiMocks,
}));

vi.mock('@api/domains/orgFeatureFlags', () => ({
  listOrgFeatureFlags: listOrgFlagsMock,
}));

vi.mock('@api/domains/financialsCheckout', () => ({
  financialsCheckoutApi: { confirmSubscriptionCheckout: vi.fn() },
}));

import { StakeholderPrincipalProvider } from './StakeholderPrincipalContext';
import {
  MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
  WorkspaceProvider,
  useWorkspace,
} from './WorkspaceContext';

function makePrincipal(
  id: string,
  kind: StakeholderPrincipal['principalKind'],
  displayName: string,
): StakeholderPrincipal {
  return {
    id,
    principalKind: kind,
    displayName,
    slug: id,
    linkedNonprofitId: null,
    ein: null,
    domain: null,
    metadata: {},
    createdBy: 'u-stakeholder',
    createdAt: '',
    updatedAt: '',
  };
}

function makeMembership(p: StakeholderPrincipal): PrincipalMembership {
  return {
    id: `mem-${p.id}`,
    principalId: p.id,
    userId: 'u-stakeholder',
    roleTier: 'owner',
    title: 'Program Officer',
    isDefault: true,
    status: 'active',
    createdAt: '',
    principal: p,
  };
}

function StakeholderWorkspaceProbe() {
  const ws = useWorkspace() as {
    principalKind?: string | null;
    workspaceScopeId?: string | null;
    targetNonprofitId?: string | null;
    canMountSceneOverlays?: boolean;
    multiStakeholderEnabled?: boolean;
    isDashboardEligible?: boolean;
    activePrincipal?: { id: string; displayName: string } | null;
    isOrgFlagEnabled?: (flag: string) => boolean;
  };
  return (
    <div data-testid="stakeholder-ws-probe">
      <span data-testid="kind">{ws.principalKind ?? 'none'}</span>
      <span data-testid="scope">{ws.workspaceScopeId ?? 'none'}</span>
      <span data-testid="target">{ws.targetNonprofitId ?? 'none'}</span>
      <span data-testid="overlays">{String(Boolean(ws.canMountSceneOverlays))}</span>
      <span data-testid="enabled">{String(Boolean(ws.multiStakeholderEnabled))}</span>
      <span data-testid="eligible">{String(Boolean(ws.isDashboardEligible))}</span>
      <span data-testid="flag-fn">
        {String(Boolean(ws.isOrgFlagEnabled?.(MULTI_STAKEHOLDER_ORCHESTRATION_FLAG)))}
      </span>
      <span data-testid="principal-name">{ws.activePrincipal?.displayName ?? 'none'}</span>
    </div>
  );
}

describe('WorkspaceContext multi-stakeholder integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.removeItem(INTERNAL_PREVIEW_STORAGE_KEY);
    authMock.user = { id: 'u-stakeholder', email: 'partner@foundation.org' };
    profileMock.profile = {
      id: 'u-stakeholder',
      user_type: 'donor',
      nonprofit_id: null,
      capabilities: [],
    };
    principalApiMocks.listMyPrincipalMemberships.mockResolvedValue({ data: [], error: null });
    principalApiMocks.listBilateralGrantsForPrincipal.mockResolvedValue({ data: [], error: null });
    listOrgFlagsMock.mockResolvedValue({ data: [], error: null });
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(INTERNAL_PREVIEW_STORAGE_KEY);
  });

  it('resolves null-safe principal scope, scene overlays, and dashboard eligibility when a foundation principal has no nonprofit', async () => {
    const foundation = makePrincipal('prin-found-1', 'foundation', 'Bay Area Civic Fund');
    principalApiMocks.listMyPrincipalMemberships.mockResolvedValueOnce({
      data: [makeMembership(foundation)],
      error: null,
    });

    render(
      <StakeholderPrincipalProvider enabled userId="u-stakeholder">
        <WorkspaceProvider nonprofit={{ id: 'unclaimed-user-dashboard', plan_type: 'free' }}>
          <StakeholderWorkspaceProbe />
        </WorkspaceProvider>
      </StakeholderPrincipalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('kind').textContent).toBe('foundation');
    });
    expect(screen.getByTestId('scope').textContent).toBe('prin-found-1');
    expect(screen.getByTestId('target').textContent).toBe('none');
    expect(screen.getByTestId('overlays').textContent).toBe('true');
    expect(screen.getByTestId('enabled').textContent).toBe('true');
    expect(screen.getByTestId('eligible').textContent).toBe('true');
    expect(screen.getByTestId('flag-fn').textContent).toBe('true');
    expect(screen.getByTestId('principal-name').textContent).toBe('Bay Area Civic Fund');
  });

  it('promotes workspaceScopeId to targetNonprofitId when an active bilateral workspace grant exists', async () => {
    const board = makePrincipal('prin-board-1', 'board', 'Maya Lin');
    const liveGrant: BilateralWorkspaceGrant = {
      id: 'grant-1',
      grantorNonprofitId: 'np-narika',
      granteePrincipalId: 'prin-board-1',
      relationshipKind: 'board_fiduciary',
      grantedScopes: ['finance:read', 'governance:board_packets'],
      status: 'active',
      expiresAt: null,
      createdBy: null,
      createdAt: '',
    };
    principalApiMocks.listMyPrincipalMemberships.mockResolvedValueOnce({
      data: [makeMembership(board)],
      error: null,
    });
    principalApiMocks.listBilateralGrantsForPrincipal.mockResolvedValueOnce({
      data: [liveGrant],
      error: null,
    });

    render(
      <StakeholderPrincipalProvider enabled userId="u-stakeholder">
        <WorkspaceProvider nonprofit={{ id: 'unclaimed-user-dashboard', plan_type: 'free' }}>
          <StakeholderWorkspaceProbe />
        </WorkspaceProvider>
      </StakeholderPrincipalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('target').textContent).toBe('np-narika');
    });
    expect(screen.getByTestId('scope').textContent).toBe('np-narika');
    expect(screen.getByTestId('overlays').textContent).toBe('true');
  });

  it('auto-enables multi_stakeholder_orchestration_v1 on resolved nonprofits and honors kill-switch override', async () => {
    profileMock.profile = {
      id: 'u-stakeholder',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'mind-light-test-nonprofit',
      capabilities: [],
    };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <WorkspaceProvider
          nonprofit={{ id: 'mind-light-test-nonprofit', plan_type: 'verified', country: 'US' }}
        >
          <StakeholderWorkspaceProbe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('enabled').textContent).toBe('true');
    });
    expect(screen.getByTestId('scope').textContent).toBe('mind-light-test-nonprofit');
    cleanup();

    listOrgFlagsMock.mockResolvedValueOnce({
      data: [{ flag_key: MULTI_STAKEHOLDER_ORCHESTRATION_FLAG, enabled: false }],
      error: null,
    });
    profileMock.profile = {
      id: 'u-stakeholder',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'customer-org-1',
      capabilities: [],
    };
    const qcKill = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qcKill}>
        <WorkspaceProvider
          nonprofit={{ id: 'customer-org-1', plan_type: 'verified', country: 'US' }}
        >
          <StakeholderWorkspaceProbe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('enabled').textContent).toBe('false');
    });
  });
});
