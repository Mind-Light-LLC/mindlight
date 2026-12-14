import { describe, it, expect, vi, beforeEach } from 'vitest';
import financialsApi from './financials';

vi.mock('@api/client', () => ({
  default: {
    get: vi.fn(),
    update: vi.fn(),
    query: vi.fn(),
    list: vi.fn(),
    rpc: vi.fn(),
    insert: vi.fn(),
    upsert: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    invoke: vi.fn(),
    updateWhere: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('financialsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Donations & Tickets', () => {
    it('listDonations filters by nonprofit and completed status', async () => {
      await financialsApi.listDonations('np-1');
      expect(api.list).toHaveBeenCalledWith('donations', {
        nonprofit_id: 'np-1',
        status: 'completed',
      });
    });

    it('listDonorDonations includes nonprofit details for the receipt donee', async () => {
      await financialsApi.listDonorDonations('p-1');
      expect(api.list).toHaveBeenCalledWith(
        'donations',
        { profile_id: 'p-1' },
        expect.objectContaining({ select: '*, nonprofits:nonprofits_public(name, logo_url, ein)' }),
      );
    });
  });

  describe('Stripe Service Invocations', () => {
    it('createPaymentIntent routes to stripe-api edge function', async () => {
      await financialsApi.createPaymentIntent({ amount: 1000 });
      expect(api.invoke).toHaveBeenCalledWith('stripe-api', {
        action: 'payment-intent',
        amount: 1000,
      });
    });

    it('createQuickDonation routes to stripe-api with quick-donation action', async () => {
      await financialsApi.createQuickDonation({ cardId: 'pm_1' });
      expect(api.invoke).toHaveBeenCalledWith('stripe-api', {
        action: 'quick-donation',
        cardId: 'pm_1',
      });
    });

    it('createStripeConnectAccount routes to stripe-api with connect-account action', async () => {
      await financialsApi.createStripeConnectAccount({ country: 'US' });
      expect(api.invoke).toHaveBeenCalledWith('stripe-api', {
        action: 'connect-account',
        country: 'US',
      });
    });

    it('getPaymentMethods routes to stripe-api with payment-methods action + customerId', async () => {
      await financialsApi.getPaymentMethods('cus_123');
      expect(api.invoke).toHaveBeenCalledWith('stripe-api', {
        action: 'payment-methods',
        customerId: 'cus_123',
      });
    });

    it('getInvoices routes to stripe-api with get-invoices action + customerId', async () => {
      await financialsApi.getInvoices('cus_456');
      expect(api.invoke).toHaveBeenCalledWith('stripe-api', {
        action: 'get-invoices',
        customerId: 'cus_456',
      });
    });
  });

  describe('Plaid Service Invocations', () => {
    it('plaidCreateLinkToken routes to plaid-api', async () => {
      await financialsApi.plaidCreateLinkToken({ userId: 'u-1' });
      expect(api.invoke).toHaveBeenCalledWith('plaid-api', {
        action: 'create-link-token',
        userId: 'u-1',
      });
    });

    it('listPlaidAccounts includes connected institution details', async () => {
      await financialsApi.listPlaidAccounts('np-1');
      expect(api.list).toHaveBeenCalledWith(
        'plaid_accounts',
        { nonprofit_id: 'np-1', is_hidden: false },
        expect.objectContaining({ select: expect.stringContaining('plaid_connections') }),
      );
    });
  });

  describe('Budgets, Funds & Goals', () => {
    it('getActiveBudget queries for single active record', async () => {
      const mockSingle = vi.fn();
      const mockEq2 = vi.fn(() => ({ single: mockSingle }));
      const mockEq1 = vi.fn(() => ({ eq: mockEq2 }));
      const mockSelect = vi.fn(() => ({ eq: mockEq1 }));

      await financialsApi.getActiveBudget('np-1');

      const builder = api.query.mock.calls[0][1];
      builder({ select: mockSelect });

      expect(mockSelect).toHaveBeenCalledWith('*');
      expect(mockEq1).toHaveBeenCalledWith('nonprofit_id', 'np-1');
      expect(mockEq2).toHaveBeenCalledWith('status', 'active');
      expect(mockSingle).toHaveBeenCalled();
    });

    it('updateFund uses updateWhere with timestamp', async () => {
      await financialsApi.updateFund('f-1', { name: 'New Fund' } as any);
      expect(api.updateWhere).toHaveBeenCalledWith(
        'nonprofit_funds',
        { id: 'f-1' },
        expect.objectContaining({ name: 'New Fund', updated_at: expect.any(String) }),
      );
    });

    it('softDeleteGoal sets status to cancelled', async () => {
      await financialsApi.softDeleteGoal('g-1');
      expect(api.updateWhere).toHaveBeenCalledWith(
        'nonprofit_goals',
        { id: 'g-1' },
        { status: 'cancelled' },
      );
    });
  });

  describe('Compliance Reports', () => {
    it('getComplianceReport queries by nonprofit and year', async () => {
      const mockSingle = vi.fn();
      const mockEq2 = vi.fn(() => ({ single: mockSingle }));
      const mockEq1 = vi.fn(() => ({ eq: mockEq2 }));
      const mockSelect = vi.fn(() => ({ eq: mockEq1 }));

      await financialsApi.getComplianceReport('np-1', 2026);

      const builder = api.query.mock.calls[0][1];
      builder({ select: mockSelect });

      expect(mockEq1).toHaveBeenCalledWith('nonprofit_id', 'np-1');
      expect(mockEq2).toHaveBeenCalledWith('fiscal_year', 2026);
    });

    it('upsertComplianceReport applies correct conflict constraint', async () => {
      await financialsApi.upsertComplianceReport({ nonprofit_id: 'np-1', fiscal_year: 2026 });
      expect(api.upsert).toHaveBeenCalledWith(
        'compliance_reports',
        expect.objectContaining({ nonprofit_id: 'np-1', updated_at: expect.any(String) }),
        { onConflict: 'nonprofit_id,fiscal_year' },
      );
    });
  });
});
