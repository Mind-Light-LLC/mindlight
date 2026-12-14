import type React from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';

const authState = vi.hoisted(() => ({
  user: {
    email: 'elena@narika.org',
    user_metadata: { full_name: 'Elena Vega' },
  } as {
    email?: string | null;
    user_metadata?: { full_name?: string; name?: string } | null;
  } | null,
}));

const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
}));

const fetchProfileMock = vi.hoisted(() => vi.fn());
const refreshMembershipsMock = vi.hoisted(() => vi.fn());
const linkExistingMock = vi.hoisted(() => vi.fn());
const provisionEinMock = vi.hoisted(() => vi.fn());
const provisionPrincipalMock = vi.hoisted(() => vi.fn());
const searchMock = vi.hoisted(() => vi.fn());

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ fetchProfile: fetchProfileMock }),
}));

vi.mock('@contexts/StakeholderPrincipalContext', () => ({
  useStakeholderPrincipal: () => ({ refreshMemberships: refreshMembershipsMock }),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMocks,
}));

vi.mock('@lib/nonprofitFederatedSearch', async () => {
  const actual = await vi.importActual<typeof import('@lib/nonprofitFederatedSearch')>(
    '@lib/nonprofitFederatedSearch',
  );
  return {
    ...actual,
    federatedNonprofitSearchWithOutcome: (...args: unknown[]) => searchMock(...args),
  };
});

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api')>('@api');
  return {
    ...actual,
    provisionRoleDoorPrincipal: (...args: unknown[]) => provisionPrincipalMock(...args),
    adminApi: {
      ...actual.adminApi,
      linkCreateAccountExistingNonprofit: (...args: unknown[]) => linkExistingMock(...args),
      createAccountProvisionFromEin: (...args: unknown[]) => provisionEinMock(...args),
    },
  };
});

import { useOrgVerificationForm } from './useOrgVerificationForm';

const submitEvent = { preventDefault: vi.fn() } as unknown as React.FormEvent;

const MINDLIGHT_ORG: FederatedNonprofit = {
  id: 'np-narika',
  name: 'Narika',
  ein: '943166798',
  city: 'Fremont',
  state: 'CA',
  address: '39155 Liberty St',
  zip: '94538',
  category: 'Human Services',
  description: 'Community support',
  logo_url: null,
  website_url: 'https://narika.org',
  owner_id: null,
  source: 'mindlight',
  is_verified: true,
  total_revenue: null,
  ntee_code: 'P20',
};

describe('useOrgVerificationForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = {
      email: 'elena@narika.org',
      user_metadata: { full_name: 'Elena Vega' },
    };
    fetchProfileMock.mockResolvedValue(null);
    refreshMembershipsMock.mockResolvedValue(undefined);
  });

  it('links an existing Mind Light nonprofit via adminApi.linkCreateAccountExistingNonprofit after registry selection', async () => {
    const onOpenWorkspace = vi.fn();
    searchMock.mockResolvedValueOnce({ rows: [MINDLIGHT_ORG] });
    linkExistingMock.mockResolvedValueOnce({
      data: { nonprofitId: 'np-narika', dashboardPath: '/dashboard/np-narika' },
      error: null,
    });

    const { result } = renderHook(() =>
      useOrgVerificationForm({
        door: 'nonprofit',
        userId: 'user-np-1',
        onOpenWorkspace,
      }),
    );

    act(() => result.current.setQuery('x'));
    await act(async () => {
      await result.current.handleSearch(submitEvent);
    });
    expect(result.current.errorMessage).toBe('Enter an organization name or EIN to search.');

    act(() => result.current.setQuery('Narika'));
    await act(async () => {
      await result.current.handleSearch(submitEvent);
    });
    expect(result.current.results).toHaveLength(1);

    act(() => result.current.handleSelectOrg(MINDLIGHT_ORG));
    expect(result.current.mode).toBe('claim');
    expect(result.current.ein).toBe('94-3166798');

    await act(async () => {
      await result.current.handleSubmit(submitEvent);
    });
    expect(result.current.errorMessage).toContain('Confirm your affiliation');

    act(() => result.current.setConfirmed(true));
    await act(async () => {
      await result.current.handleSubmit(submitEvent);
    });

    expect(linkExistingMock).toHaveBeenCalledWith({
      adminIntent: true,
      fullName: 'Elena Vega',
      nonprofitId: 'np-narika',
      positionTitle: 'Executive Director / CEO',
    });
    expect(provisionEinMock).not.toHaveBeenCalled();
    expect(fetchProfileMock).toHaveBeenCalledWith('user-np-1', { silent: true });
    expect(refreshMembershipsMock).toHaveBeenCalledTimes(1);
    expect(onOpenWorkspace).toHaveBeenCalledWith(
      expect.objectContaining({
        door: 'nonprofit',
        organizationName: 'Narika',
        destination: '/dashboard/np-narika',
      }),
    );
  });

  it('provisions a new nonprofit from a 9-digit EIN and surfaces backend errors cleanly', async () => {
    const onOpenWorkspace = vi.fn();
    provisionEinMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Email domain mismatch for EIN.' },
    });

    const { result } = renderHook(() =>
      useOrgVerificationForm({
        door: 'nonprofit',
        userId: 'user-np-2',
        onOpenWorkspace,
      }),
    );

    act(() => {
      result.current.setOrgName('Oakland Harvest');
      result.current.setEin('94-3318920');
      result.current.setWebsite('https://oaklandharvest.org');
      result.current.setConfirmed(true);
    });

    await act(async () => {
      await result.current.handleSubmit(submitEvent);
    });

    expect(provisionEinMock).toHaveBeenCalledWith({
      ein: '943318920',
      workEmail: 'elena@narika.org',
      organizationName: 'Oakland Harvest',
      fullName: 'Elena Vega',
      positionTitle: 'Executive Director / CEO',
      websiteUrl: 'https://oaklandharvest.org',
    });
    expect(result.current.errorMessage).toBe('Email domain mismatch for EIN.');
    expect(toastMocks.error).toHaveBeenCalledWith('Email domain mismatch for EIN.');
    expect(onOpenWorkspace).not.toHaveBeenCalled();
  });

  it('validates corporate annual matching cap and provisions corporate principal metadata', async () => {
    const onOpenWorkspace = vi.fn();
    provisionPrincipalMock.mockResolvedValueOnce({
      data: { landingPath: '/dashboard' },
      error: null,
    });

    const { result } = renderHook(() =>
      useOrgVerificationForm({
        door: 'corporate',
        userId: 'user-corp-1',
        initialInviteToken: 'inv_tok_1',
        onOpenWorkspace,
      }),
    );

    await act(async () => {
      await result.current.handleSubmit(submitEvent);
    });
    expect(result.current.errorMessage).toContain('Enter your company');

    act(() => {
      result.current.setOrgName('Solstice Bio');
      result.current.setAnnualPoolDollars('-100');
    });
    await act(async () => {
      await result.current.handleSubmit(submitEvent);
    });
    expect(result.current.errorMessage).toContain('non-negative dollar amount');

    act(() => {
      result.current.setAnnualPoolDollars('25,000');
      result.current.setIndustry('Biotech');
      result.current.setWebsite('https://solsticebio.com');
    });
    await act(async () => {
      await result.current.handleSubmit(submitEvent);
    });

    expect(provisionPrincipalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        door: 'corporate',
        userId: 'user-corp-1',
        displayName: 'Solstice Bio',
        inviteToken: 'inv_tok_1',
        annualPoolCents: 2_500_000,
      }),
    );
    expect(onOpenWorkspace).toHaveBeenCalledWith(
      expect.objectContaining({
        door: 'corporate',
        organizationName: 'Solstice Bio',
        destination: '/dashboard',
      }),
    );
  });
});
