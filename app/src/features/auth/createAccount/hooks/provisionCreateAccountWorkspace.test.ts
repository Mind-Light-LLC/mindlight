import { mocks, fixtureInput as input, attempt } from './createAccountLifecycle.testUtils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import type { CreateAccountInput } from './createAccountFlowTypes';
import { provisionCreateAccountWorkspace } from './provisionCreateAccountWorkspace';

function dependencies() {
  const guard = attempt();
  return {
    abandon: guard.abandon,
    attempt: guard,
    navigate: vi.fn(),
    fetchProfile: vi.fn().mockResolvedValue({
      nonprofit_id: 'np-A',
      user_type: 'nonprofit_admin',
    }),
    setClaimBlockedContext: vi.fn(),
    setClaimantSnapshot: vi.fn(),
    setError: vi.fn(),
    setPhase: vi.fn(),
  };
}

describe('provisionCreateAccountWorkspace destination routing and global provisioning', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('navigates to the canonical dashboard path via dashboardPathFor when dashboardPath is omitted', async () => {
    mocks.provision.mockResolvedValueOnce({
      data: {
        success: true,
        nonprofitId: 'np-A',
      },
      error: null,
    });
    const deps = dependencies();
    const result = await provisionCreateAccountWorkspace(input, 'fixture-user', 'tok-1', deps);

    expect(result).toEqual({
      kind: 'navigated',
      destination: '/dashboard/np-A',
    });
    expect(deps.navigate).toHaveBeenCalledWith('/dashboard/np-A', { replace: true });
  });

  it('prefers an explicit dashboardPath returned by provisioning when present', async () => {
    mocks.provision.mockResolvedValueOnce({
      data: {
        success: true,
        nonprofitId: 'np-A',
        dashboardPath: '/dashboard/11111111-2222-4333-8444-555555555555',
      },
      error: null,
    });
    const deps = dependencies();
    const result = await provisionCreateAccountWorkspace(input, 'fixture-user', 'tok-1', deps);

    expect(result).toEqual({
      kind: 'navigated',
      destination: '/dashboard/11111111-2222-4333-8444-555555555555',
    });
    expect(deps.navigate).toHaveBeenCalledWith('/dashboard/11111111-2222-4333-8444-555555555555', {
      replace: true,
    });
  });

  it('routes non-mindlight external registry picks (wikidata/ror) with no ID through provisionFromEin with allowUnregistered and registry metadata', async () => {
    mocks.provision.mockResolvedValueOnce({
      data: {
        success: true,
        nonprofitId: 'np-A',
        dashboardPath: '/dashboard/np-A',
      },
      error: null,
    });
    const globalInput: CreateAccountInput = {
      ...input,
      nonprofitName: 'Amref Health Africa',
      entryMode: 'workspace_list',
      einRaw: '',
      country: 'KE',
      nonprofitWebsiteUrl: 'https://amref.org',
      registryMatch: {
        id: 'wikidata_Q267941',
        name: 'Amref Health Africa',
        ein: null,
        city: 'Nairobi',
        state: 'Nairobi County',
        address: '',
        category: 'Health',
        description: 'Community health across Africa',
        logo_url: 'https://amref.org/logo.png',
        website_url: 'https://amref.org',
        owner_id: null,
        source: 'wikidata' as FederatedNonprofit['source'],
        is_verified: false,
        total_revenue: null,
        ntee_code: null,
      },
    };

    const deps = dependencies();
    await provisionCreateAccountWorkspace(globalInput, 'fixture-user', 'tok-ke', deps);

    expect(mocks.provision).toHaveBeenCalledWith(
      expect.objectContaining({
        ein: '',
        allowUnregistered: true,
        country: 'KE',
        organizationName: 'Amref Health Africa',
        city: 'Nairobi',
        state: 'Nairobi County',
        description: 'Community health across Africa',
        logoUrl: 'https://amref.org/logo.png',
        websiteUrl: 'https://amref.org',
      }),
      { accessToken: 'tok-ke' },
    );
  });

  it('passes allowUnregistered: false when an identifier is supplied', async () => {
    mocks.provision.mockResolvedValueOnce({
      data: {
        success: true,
        nonprofitId: 'np-A',
      },
      error: null,
    });
    const deps = dependencies();
    await provisionCreateAccountWorkspace(
      { ...input, country: 'CA', einRaw: '123456789RR0001' },
      'fixture-user',
      'tok-ca',
      deps,
    );

    expect(mocks.provision).toHaveBeenCalledWith(
      expect.objectContaining({
        ein: '123456789RR0001',
        allowUnregistered: false,
        country: 'CA',
      }),
      { accessToken: 'tok-ca' },
    );
  });
});
