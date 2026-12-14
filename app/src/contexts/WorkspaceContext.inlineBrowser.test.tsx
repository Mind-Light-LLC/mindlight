import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PHIL_INLINE_BROWSER_CAPABILITY,
  WorkspaceProvider,
  isPhilInlineBrowserEnabled,
  useWorkspace,
} from './WorkspaceContext';

const authMock = vi.hoisted(() => ({
  user: { id: 'user-1', email: 'staff@mindlight.studio' } as {
    id: string;
    email?: string;
  } | null,
}));

const profileMock = vi.hoisted(() => ({
  profile: {
    id: 'user-1',
    user_type: 'nonprofit_admin',
    nonprofit_id: 'mind-light-test-nonprofit',
    capabilities: [] as string[],
  } as Record<string, unknown> | null,
}));

const flagsApiMock = vi.hoisted(() => ({
  listOrgFeatureFlags: vi.fn(async () => ({
    data: [] as Array<{ flag_key: string; enabled: boolean }>,
    error: null,
  })),
}));

vi.mock('./AuthContext', () => ({
  useAuth: () => ({ user: authMock.user }),
}));

vi.mock('./UserProfileContext', () => ({
  useProfile: () => ({ profile: profileMock.profile }),
}));

vi.mock('@api/domains/orgFeatureFlags', () => ({
  listOrgFeatureFlags: flagsApiMock.listOrgFeatureFlags,
}));

function InlineBrowserProbe() {
  const ws = useWorkspace() as { philInlineBrowserEnabled?: boolean };
  return (
    <span data-testid="ws-inline-browser">{String(Boolean(ws.philInlineBrowserEnabled))}</span>
  );
}

afterEach(() => {
  cleanup();
});

describe('WorkspaceContext inline browser flag', () => {
  it('enables inline browser across resolved orgs by default and fails closed for unresolved workspaces', () => {
    expect(isPhilInlineBrowserEnabled({ nonprofitId: 'mind-light-test-nonprofit' })).toBe(true);
    expect(
      isPhilInlineBrowserEnabled({
        nonprofitId: 'org-uuid-123',
        nonprofitSlug: 'mind-light-test-nonprofit',
      }),
    ).toBe(true);
    expect(isPhilInlineBrowserEnabled({ nonprofitId: 'customer-org-1' })).toBe(true);
    expect(isPhilInlineBrowserEnabled({ nonprofitId: '' })).toBe(false);
    expect(isPhilInlineBrowserEnabled({ nonprofitId: 'unclaimed-user-dashboard' })).toBe(false);
  });

  it('fails closed on kill switch, demo mode, or org flags error', () => {
    expect(
      isPhilInlineBrowserEnabled({
        nonprofitId: 'mind-light-test-nonprofit',
        killSwitchDisabled: true,
      }),
    ).toBe(false);
    expect(
      isPhilInlineBrowserEnabled({
        nonprofitId: 'mind-light-test-nonprofit',
        isDemoMode: true,
      }),
    ).toBe(false);
    expect(
      isPhilInlineBrowserEnabled({
        nonprofitId: 'mind-light-test-nonprofit',
        orgFlagsError: true,
      }),
    ).toBe(false);
  });

  it('allows explicit per-org rollout via org_feature_flags or capability', () => {
    expect(
      isPhilInlineBrowserEnabled({
        nonprofitId: 'customer-org-1',
        orgFlagEnabled: true,
      }),
    ).toBe(true);
    expect(
      isPhilInlineBrowserEnabled({
        nonprofitId: 'customer-org-1',
        userCapabilities: [PHIL_INLINE_BROWSER_CAPABILITY],
      }),
    ).toBe(true);
  });

  it('exposes philInlineBrowserEnabled default-on across resolved orgs and honors explicit kill-switch overrides', async () => {
    flagsApiMock.listOrgFeatureFlags.mockResolvedValue({ data: [], error: null });
    const { rerender } = render(
      <WorkspaceProvider
        nonprofit={{
          id: 'mind-light-test-nonprofit',
          slug: 'mind-light-test-nonprofit',
          owner_id: 'user-1',
        }}
      >
        <InlineBrowserProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('ws-inline-browser').textContent).toBe('true');

    rerender(
      <WorkspaceProvider
        nonprofit={{
          id: 'customer-org-2',
          slug: 'customer-org-2',
          owner_id: 'user-1',
        }}
      >
        <InlineBrowserProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('ws-inline-browser').textContent).toBe('true');
    cleanup();

    flagsApiMock.listOrgFeatureFlags.mockResolvedValue({
      data: [{ flag_key: PHIL_INLINE_BROWSER_CAPABILITY, enabled: false }],
      error: null,
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <WorkspaceProvider
          nonprofit={{
            id: 'customer-org-2',
            slug: 'customer-org-2',
            owner_id: 'user-1',
          }}
        >
          <InlineBrowserProbe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('ws-inline-browser').textContent).toBe('false');
    });
  });
});
