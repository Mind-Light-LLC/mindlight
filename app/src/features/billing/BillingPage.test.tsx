import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import BillingPage from './BillingPage';
import type {
  BillingOrganization,
  BillingProfile,
  BillingUser,
} from './billing-page/billingPageTypes';

const mockSignOutAuth = vi.fn();
const mockListDonorDonations = vi.fn();
const mockListDonorTickets = vi.fn();
const mockListDonorRsvps = vi.fn();
const mockGetPaymentMethods = vi.fn();
const mockGetInvoices = vi.fn();
const mockFetchWorkspaceBillingSummary = vi.fn();
const mockFetchPendingSummary = vi.fn();
const mockRefreshOrg = vi.fn();
const mockOpenBillingPortal = vi.fn();

let mockAuthUser: BillingUser | null = { id: 'user-1', email: 'director@narika.org' };
let mockProfile: BillingProfile = {
  full_name: 'Elena Director',
  user_type: 'nonprofit_admin',
  nonprofit_id: 'org-1',
  workspaceAccess: {
    accessState: 'active_admin',
    nonprofitId: 'org-1',
    identityType: 'nonprofit_admin',
  },
};
let mockOrgState: {
  org: BillingOrganization | null;
  usage: Record<string, unknown> | null;
  userRole: string;
  isLoading: boolean;
  error: Error | string | null;
  refresh: () => void;
} = {
  org: {
    id: 'org-1',
    name: 'Narika',
    ein: '94-3178823',
    plan_type: 'plus',
    stripe_customer_id: 'cus_123',
  },
  usage: null,
  userRole: 'admin',
  isLoading: false,
  error: null,
  refresh: () => mockRefreshOrg(),
};

vi.mock('@api/domains/auth', () => ({
  signOutAuth: () => mockSignOutAuth(),
}));

vi.mock('@api', () => ({
  financialsApi: {
    listDonorDonations: (...args: unknown[]) => mockListDonorDonations(...args),
    listDonorTickets: (...args: unknown[]) => mockListDonorTickets(...args),
    listDonorRsvps: (...args: unknown[]) => mockListDonorRsvps(...args),
    getPaymentMethods: (...args: unknown[]) => mockGetPaymentMethods(...args),
    getInvoices: (...args: unknown[]) => mockGetInvoices(...args),
  },
  dashboardApi: {
    fetchWorkspaceBillingSummary: (...args: unknown[]) => mockFetchWorkspaceBillingSummary(...args),
    fetchPendingMemberOrgBillingSummary: (...args: unknown[]) => mockFetchPendingSummary(...args),
  },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockAuthUser }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: mockProfile }),
}));

vi.mock('@/hooks/useOrganization', () => ({
  useOrganization: () => mockOrgState,
}));

vi.mock('@hooks/useStripeCheckout', () => ({
  useStripeCheckout: () => ({
    openBillingPortal: mockOpenBillingPortal,
    redirectToCheckout: vi.fn(),
    isRedirecting: false,
  }),
}));

vi.mock('./views/AdminBillingView', () => ({
  default: () => <div data-testid="admin-billing-view">Admin Billing View</div>,
}));

vi.mock('./views/StaffBillingView', () => ({
  default: () => <div data-testid="staff-billing-view">Staff Billing View</div>,
}));

vi.mock('./views/DonorBillingView', () => ({
  default: () => <div data-testid="donor-billing-view">Donor Billing View</div>,
}));

const assignSpy = vi.fn();

describe('BillingPage standalone My Billing screen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Object.defineProperty(window, 'location', {
      value: { ...window.location, assign: assignSpy },
      writable: true,
    });

    mockAuthUser = { id: 'user-1', email: 'director@narika.org' };
    mockProfile = {
      full_name: 'Elena Director',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'org-1',
      workspaceAccess: {
        accessState: 'active_admin',
        nonprofitId: 'org-1',
        identityType: 'nonprofit_admin',
      },
    };
    mockOrgState = {
      org: {
        id: 'org-1',
        name: 'Narika',
        ein: '94-3178823',
        plan_type: 'plus',
        stripe_customer_id: 'cus_123',
      },
      usage: null,
      userRole: 'admin',
      isLoading: false,
      error: null,
      refresh: () => mockRefreshOrg(),
    };

    mockSignOutAuth.mockResolvedValue({ error: null });
    mockListDonorDonations.mockResolvedValue({ data: [] });
    mockListDonorTickets.mockResolvedValue({ data: [] });
    mockListDonorRsvps.mockResolvedValue({ data: [] });
    mockGetPaymentMethods.mockResolvedValue({ data: [] });
    mockGetInvoices.mockResolvedValue({ data: [] });
    mockFetchWorkspaceBillingSummary.mockResolvedValue({ data: null, error: null });
    mockFetchPendingSummary.mockResolvedValue({ data: null, error: null });
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders standalone My Billing heading, subtitle, top bar links, and admin overview', async () => {
    render(
      <MemoryRouter>
        <BillingPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'My Billing' })).toBeInTheDocument();
    expect(
      screen.getByText('Account details, workspace plan, usage capacity, and billing history.'),
    ).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Billing navigation' });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^home$/i })).toHaveAttribute('href', '/');

    await waitFor(() => {
      expect(screen.getByTestId('admin-billing-view')).toBeInTheDocument();
    });

    expect(screen.getByText('Elena Director')).toBeInTheDocument();
    expect(screen.getByText('Workspace Admin')).toBeInTheDocument();
    expect(screen.getByText('Plus ($50/mo)')).toBeInTheDocument();
  });

  it('logs out best-effort, clears sb-* localStorage keys, and redirects to /', async () => {
    mockSignOutAuth.mockRejectedValueOnce(new Error('offline'));
    localStorage.setItem('sb-test-auth-token', '{"access_token":"abc"}');
    localStorage.setItem('ml-theme', 'light');

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <BillingPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('admin-billing-view')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /log out/i }));

    expect(mockSignOutAuth).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('sb-test-auth-token')).toBeNull();
    expect(localStorage.getItem('ml-theme')).toBe('light');
    expect(assignSpy).toHaveBeenCalledWith('/');
  });

  it('renders NoWorkspaceBillingCard when a new non-donor user has no connected workspace yet', async () => {
    mockProfile = {
      full_name: 'New Nonprofit Lead',
      user_type: 'nonprofit_admin',
      nonprofit_id: null,
      workspaceAccess: null,
    };
    mockOrgState = {
      org: null,
      usage: null,
      userRole: 'donor',
      isLoading: false,
      error: null,
      refresh: () => mockRefreshOrg(),
    };

    render(
      <MemoryRouter>
        <BillingPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          'No active workspace subscription yet. Mind Light Standard is $0 forever once you connect your organization.',
        ),
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Account Active')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /find your organization/i })).toHaveAttribute(
      'href',
      '/onboarding',
    );
  });

  it('renders error alert and retries fetching when billing records fail', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockListDonorDonations.mockRejectedValueOnce(new Error('Network failure'));

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <BillingPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Could not load billing records. Please try again.',
      );
    });

    mockListDonorDonations.mockResolvedValueOnce({ data: [] });
    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByTestId('admin-billing-view')).toBeInTheDocument();
    });
    consoleSpy.mockRestore();
  });

  it('renders auth prompt when no user session exists', () => {
    mockAuthUser = null;
    render(
      <MemoryRouter>
        <BillingPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Please sign in to view My Billing')).toBeInTheDocument();
  });
});
