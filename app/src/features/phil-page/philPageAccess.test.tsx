import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHIL_PAGE_CAPABILITY, WorkspaceProvider, useWorkspace } from '@contexts/WorkspaceContext';

const authMock = vi.hoisted(() => ({
  user: { id: 'u-owner', email: 'founder@rivertown.org' } as { id: string; email: string } | null,
}));
const profileMock = vi.hoisted(() => ({ capabilities: [] as string[] }));
const listOrgFlagsMock = vi.hoisted(() => vi.fn());

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: authMock.user }),
}));
vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({
    profile: {
      id: 'u-owner',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: profileMock.capabilities,
    },
  }),
}));
vi.mock('@api/domains/orgFeatureFlags', () => ({
  listOrgFeatureFlags: listOrgFlagsMock,
}));

function Probe() {
  const ws = useWorkspace() as { philManagePage?: boolean; isAdminOrFounder?: boolean };
  return (
    <span data-testid="gate">{`${String(ws.philManagePage)} ${String(ws.isAdminOrFounder)}`}</span>
  );
}

function renderAs(teamCapabilities: string[] = []) {
  render(
    <WorkspaceProvider
      nonprofit={{ id: 'np_1', owner_id: 'u-owner', plan_type: 'pro', country: 'US' }}
      team={[
        {
          profile_id: 'u-owner',
          role: 'founder',
          status: 'active',
          capabilities: teamCapabilities,
        },
      ]}
    >
      <Probe />
    </WorkspaceProvider>,
  );
  return screen.getByTestId('gate').textContent;
}

describe('the Phil page capability', () => {
  afterEach(() => {
    cleanup();
    authMock.user = { id: 'u-owner', email: 'founder@rivertown.org' };
    profileMock.capabilities = [];
    listOrgFlagsMock.mockReset();
  });

  it('is named phil.manage_page and defaults on at ring_2 for resolved organizations', () => {
    expect(PHIL_PAGE_CAPABILITY).toBe('phil.manage_page');
    profileMock.capabilities = ['feature:phil_ai'];
    expect(renderAs(['feature:grant_orchestrator'])).toBe('true true');
  });

  it('stays off in demo mode even when capabilities list phil.manage_page', () => {
    authMock.user = null;
    profileMock.capabilities = [PHIL_PAGE_CAPABILITY];
    expect(renderAs([PHIL_PAGE_CAPABILITY])).toBe('false false');
  });

  it('honors an explicit org_feature_flags enabled = false kill switch even for a founder', async () => {
    listOrgFlagsMock.mockResolvedValueOnce({
      data: [{ flag_key: PHIL_PAGE_CAPABILITY, enabled: false }],
      error: null,
    });
    profileMock.capabilities = [PHIL_PAGE_CAPABILITY];
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <WorkspaceProvider
          nonprofit={{ id: 'np_1', owner_id: 'u-owner', plan_type: 'pro', country: 'US' }}
          team={[
            {
              profile_id: 'u-owner',
              role: 'founder',
              status: 'active',
              capabilities: [PHIL_PAGE_CAPABILITY],
            },
          ]}
        >
          <Probe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('gate').textContent).toBe('false true');
    });
  });
});
