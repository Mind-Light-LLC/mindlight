import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useBillingPageData } from './useBillingPageData';
import type { BillingOrganization, BillingProfile, BillingUser } from './billingPageTypes';

const mockListDonorDonations = vi.fn();
const mockListDonorTickets = vi.fn();
const mockListDonorRsvps = vi.fn();
const mockGetPaymentMethods = vi.fn();
const mockGetInvoices = vi.fn();
const mockFetchWorkspaceSummary = vi.fn();
const mockFetchPendingSummary = vi.fn();
const mockRefreshOrg = vi.fn();

let mockOrgHookValue: {
  org: BillingOrganization | null;
  usage: Record<string, unknown> | null;
  userRole: string;
  isLoading: boolean;
  error: Error | string | null;
  refresh: () => void;
};

vi.mock('@api', () => ({
  financialsApi: {
    listDonorDonations: (...args: unknown[]) => mockListDonorDonations(...args),
    listDonorTickets: (...args: unknown[]) => mockListDonorTickets(...args),
    listDonorRsvps: (...args: unknown[]) => mockListDonorRsvps(...args),
    getPaymentMethods: (...args: unknown[]) => mockGetPaymentMethods(...args),
    getInvoices: (...args: unknown[]) => mockGetInvoices(...args),
  },
  dashboardApi: {
    fetchWorkspaceBillingSummary: (...args: unknown[]) => mockFetchWorkspaceSummary(...args),
    fetchPendingMemberOrgBillingSummary: (...args: unknown[]) => mockFetchPendingSummary(...args),
  },
}));

vi.mock('@/hooks/useOrganization', () => ({
  useOrganization: () => mockOrgHookValue,
}));

const USER: BillingUser = { id: 'u-1', email: 'ed@narika.org' };

describe('useBillingPageData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOrgHookValue = {
      org: {
        id: 'org-1',
        name: 'Narika',
        plan_type: 'plus',
        stripe_customer_id: 'cus_org_1',
      },
      usage: { daily_requests_count: 3 },
      userRole: 'admin',
      isLoading: false,
      error: null,
      refresh: () => mockRefreshOrg(),
    };

    mockListDonorDonations.mockResolvedValue({ data: [] });
    mockListDonorTickets.mockResolvedValue({ data: [] });
    mockListDonorRsvps.mockResolvedValue({ data: [] });
    mockGetPaymentMethods.mockResolvedValue({
      data: [{ id: 'pm_1', brand: 'visa', last4: '4242', expMonth: 12, expYear: 2028 }],
    });
    mockGetInvoices.mockResolvedValue({
      data: [{ id: 'inv_1', number: 'INV-001', amount: '$40.00', status: 'paid' }],
    });
    mockFetchWorkspaceSummary.mockResolvedValue({
      data: {
        org: {
          id: 'org-1',
          name: 'Narika',
          logo_url: null,
          plan_type: 'plus',
          contact_email: 'ed@narika.org',
        },
        usage: null,
        aiLimits: null,
        counts: { activeTeamMembers: 4, events: 1, campaigns: 1, programs: 2 },
      },
      error: null,
    });
    mockFetchPendingSummary.mockResolvedValue({ data: null, error: null });
  });

  it('loads admin billing records, Stripe customer methods/invoices, and workspace summary', async () => {
    const profile: BillingProfile = {
      full_name: 'Elena Admin',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'org-1',
    };

    const { result } = renderHook(() => useBillingPageData(USER, profile));

    await waitFor(() => {
      expect(result.current.isGlobalLoading).toBe(false);
    });

    expect(result.current.effectiveUserRole).toBe('admin');
    expect(result.current.billingData.paymentMethods).toHaveLength(1);
    expect(result.current.billingData.invoices).toHaveLength(1);
    expect(mockGetPaymentMethods).toHaveBeenCalledWith('cus_org_1');
    expect(mockGetInvoices).toHaveBeenCalledWith('cus_org_1');

    await waitFor(() => {
      expect(result.current.workspaceBillingSummary?.org.name).toBe('Narika');
    });

    act(() => {
      result.current.handleRefresh();
    });
    expect(mockRefreshOrg).toHaveBeenCalledTimes(1);
  });

  it('classifies non-donor users without a linked org as unaffiliated and true donors with giving history as donor', async () => {
    mockOrgHookValue = {
      org: null,
      usage: null,
      userRole: 'donor',
      isLoading: false,
      error: null,
      refresh: () => mockRefreshOrg(),
    };

    const newOperatorProfile: BillingProfile = {
      full_name: 'New Operator',
      user_type: 'nonprofit_admin',
      nonprofit_id: null,
    };

    const { result, rerender } = renderHook(
      ({ profile }: { profile: BillingProfile }) => useBillingPageData(USER, profile),
      { initialProps: { profile: newOperatorProfile } },
    );

    await waitFor(() => {
      expect(result.current.isGlobalLoading).toBe(false);
    });
    expect(result.current.effectiveUserRole).toBe('unaffiliated');

    mockListDonorDonations.mockResolvedValueOnce({
      data: [{ id: 'don-1', created_at: '2026-10-01T00:00:00Z', amount: 100 }],
    });

    rerender({
      profile: {
        full_name: 'New Operator',
        user_type: 'nonprofit_admin',
        stripe_customer_id: 'cus_personal_1',
      },
    });

    await waitFor(() => {
      expect(result.current.billingData.donations).toHaveLength(1);
    });
    expect(result.current.effectiveUserRole).toBe('donor');
  });

  it('fetches pending member org summary and surfaces error messages when summary fetch fails', async () => {
    mockOrgHookValue = {
      org: null,
      usage: null,
      userRole: 'donor',
      isLoading: false,
      error: null,
      refresh: () => mockRefreshOrg(),
    };
    mockFetchPendingSummary.mockResolvedValueOnce({
      data: null,
      error: { message: 'Pending preview unavailable' },
    });

    const pendingProfile: BillingProfile = {
      full_name: 'Pending Member',
      workspaceAccess: {
        accessState: 'pending_member',
        pending_nonprofit_id: 'np-pending-9',
      },
    };

    const { result } = renderHook(() => useBillingPageData(USER, pendingProfile));

    await waitFor(() => {
      expect(result.current.isPendingMember).toBe(true);
      expect(result.current.pendingSummaryError).toBe('Pending preview unavailable');
    });
    expect(result.current.effectiveUserRole).toBe('pending_member');
  });

  it('skips network fetches cleanly when user is null', () => {
    const { result } = renderHook(() => useBillingPageData(null, null));

    expect(result.current.isGlobalLoading).toBe(false);
    expect(mockListDonorDonations).not.toHaveBeenCalled();
    expect(mockFetchWorkspaceSummary).not.toHaveBeenCalled();
  });
});
