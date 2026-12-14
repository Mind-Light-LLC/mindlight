import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

// framer-motion → plain divs so panels render synchronously in jsdom.
vi.mock('framer-motion', () => ({
  motion: {
    div: React.forwardRef(({ children, ...props }: any, ref: any) => {
      const {
        initial,
        animate,
        exit,
        whileHover,
        whileTap,
        variants,
        transition,
        layout,
        ...rest
      } = props;
      return (
        <div ref={ref} {...rest}>
          {children}
        </div>
      );
    }),
    button: React.forwardRef(({ children, ...props }: any, ref: any) => {
      const { initial, animate, exit, whileHover, whileTap, variants, transition, ...rest } = props;
      return (
        <button ref={ref} {...rest}>
          {children}
        </button>
      );
    }),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const getSalesforceConnection = vi.fn();
const salesforceSync = vi.fn();
const listDonationCredits = vi.fn();
vi.mock(import('@api'), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listDonationCredits: (...args: unknown[]) => listDonationCredits(...args),
    integrationsApi: {
      ...actual.integrationsApi,
      getSalesforceConnection: (...args: unknown[]) => getSalesforceConnection(...args),
      salesforceSync: (...args: unknown[]) => salesforceSync(...args),
    },
  };
});

// The receipt door (DR-007), mocked at the module boundary so the assertion is
// about which receipt the surface asks for, not how Toast.tsx paints it.
const toast = { success: vi.fn(), error: vi.fn(), partial: vi.fn() };
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

const hookState: { donors: any[]; loading: boolean } = { donors: [], loading: false };
vi.mock('./hooks/useDonorList', () => ({
  useDonorList: () => ({
    donors: hookState.donors,
    loading: hookState.loading,
    filteredDonors: hookState.donors,
    sourceBreakdown: {},
    searchQuery: '',
    setSearchQuery: vi.fn(),
    sourceFilter: 'all',
    setSourceFilter: vi.fn(),
  }),
}));

vi.mock('./donor-profile', () => ({
  default: ({ donor }: any) => <div data-testid="profile-panel">{donor.name}</div>,
}));

import DonorCRMTable from './DonorCRMTable';

const donor = {
  id: 'd-1',
  name: 'Renata Diaz',
  email: 'renata@example.org',
  totalGiven: 900,
  giftCount: 2,
  lastGift: '2026-06-01T00:00:00Z',
  affinity: { tierConfig: { label: 'Champion', color: '#9B59B6', icon: 'crown' } },
  sources: ['mindlight'],
  campaigns: [],
  avgGift: 450,
};

describe('DonorCRMTable states', () => {
  beforeEach(() => {
    hookState.donors = [];
    hookState.loading = false;
    getSalesforceConnection.mockReset();
    getSalesforceConnection.mockResolvedValue({ data: [] });
    salesforceSync.mockReset();
    listDonationCredits.mockReset();
    listDonationCredits.mockResolvedValue({ data: [], error: null });
    toast.success.mockReset();
    toast.error.mockReset();
  });

  it('renders skeletons while the donor base loads, never the empty state', () => {
    hookState.loading = true;
    render(<DonorCRMTable nonprofitId="np-1" donations={[]} onImportCSV={vi.fn()} />);
    expect(screen.getAllByTestId('donor-row-skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Import your donors to get started/)).not.toBeInTheDocument();
  });

  it('shows the empty state only after a confirmed empty result', () => {
    render(<DonorCRMTable nonprofitId="np-1" donations={[]} onImportCSV={vi.fn()} />);
    expect(screen.getByText(/Import your donors to get started/)).toBeInTheDocument();
  });

  it('opens the donor profile in a sheet on row click', () => {
    hookState.donors = [donor];
    render(<DonorCRMTable nonprofitId="np-1" donations={[]} onImportCSV={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('donor-row'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByTestId('profile-panel')).toHaveTextContent('Renata Diaz');
  });

  it('surfaces a Salesforce connection-check failure with a retry (was silently swallowed)', async () => {
    getSalesforceConnection.mockRejectedValueOnce(new Error('boom'));
    getSalesforceConnection.mockResolvedValueOnce({ data: [{}] });
    render(<DonorCRMTable nonprofitId="np-1" donations={[]} onImportCSV={vi.fn()} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Salesforce/);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('acknowledges a sync through the receipt door, success and failure alike', async () => {
    getSalesforceConnection.mockResolvedValue({ data: [{}] });
    salesforceSync.mockResolvedValueOnce({
      data: { synced: { contacts: 3, donations: 2, campaigns: 1 } },
      error: null,
    });
    render(<DonorCRMTable nonprofitId="np-1" donations={[]} onImportCSV={vi.fn()} />);

    const sync = await screen.findByRole('button', { name: /Sync Salesforce/ });
    fireEvent.click(sync);
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Synced 3 contacts, 2 donations, 1 campaigns'),
    );

    salesforceSync.mockResolvedValueOnce({ data: null, error: new Error('token expired') });
    fireEvent.click(await screen.findByRole('button', { name: /Sync Salesforce/ }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Salesforce sync failed: token expired'),
    );
    // No private banner: the receipt is the toast, and nothing else claims the outcome.
    expect(screen.queryByText(/Sync failed/)).not.toBeInTheDocument();
  });

  it('surfaces Hard and Soft credit badges inline on donor rows when credit metadata is present', () => {
    hookState.donors = [
      { ...donor, id: 'd-hard', name: 'Hard Donor', creditType: 'hard', creditReason: 'direct' },
      {
        ...donor,
        id: 'd-soft',
        name: 'Soft Donor',
        creditType: 'soft',
        creditReason: 'daf_advisor',
        matchParentDonationId: 'don-parent-1',
      },
      { ...donor, id: 'd-plain', name: 'Plain Donor' },
    ];
    render(<DonorCRMTable nonprofitId="np-1" donations={[]} onImportCSV={vi.fn()} />);

    const badges = screen.getAllByTestId('donation-credit-badge');
    expect(badges).toHaveLength(2);
    expect(screen.getByText('Hard credit')).toBeInTheDocument();
    expect(screen.getByText('Soft credit')).toBeInTheDocument();
    expect(screen.getByText('Matched gift')).toBeInTheDocument();
  });

  it('enriches donor rows with credit badges from listDonationCredits', async () => {
    hookState.donors = [{ ...donor, id: 'd-1', crmContactId: 'contact-1' }];
    listDonationCredits.mockResolvedValueOnce({
      data: [
        {
          id: 'cred-1',
          nonprofit_id: 'np-1',
          donation_id: 'don-1',
          credit_type: 'soft',
          credit_reason: 'matching_gift',
          crm_contact_id: 'contact-1',
          crm_organization_id: null,
          match_parent_donation_id: 'don-parent-9',
          amount: 500,
          currency: 'USD',
          notes: null,
          created_at: '2026-06-01T00:00:00Z',
          deleted_at: null,
        },
      ],
      error: null,
    });

    render(<DonorCRMTable nonprofitId="np-1" donations={[]} onImportCSV={vi.fn()} />);

    expect(await screen.findByText('Soft credit')).toBeInTheDocument();
    expect(screen.getByText('Matched gift')).toBeInTheDocument();
  });
});
