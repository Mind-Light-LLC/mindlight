/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SHARED TEST FIXTURES — Kill the Boilerplate
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Reusable mock data, render helpers, and factory functions.
 * This file is split into two categories:
 *
 * 1. MOCK DATA — canonical entities, usable by any test
 * 2. REACT HELPERS — renderWithProviders, framer-motion mock factory
 *
 * For vi.mock factories (e.g. pdfHelpers), each test file must inline them
 * because vi.mock is hoisted. Use createMockDoc() helper after vi.mock setup.
 *
 * Usage:
 *   import { MOCK_NONPROFIT, createDonationSet, renderWithProviders } from '@/test/fixtures';
 */

import * as React from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { ConfirmDialogProvider } from '../components/ui/ConfirmDialog';

// ═══════════════════════════════════════════════════════════════════════════
// REACT PROVIDER WRAPPERS
// ═══════════════════════════════════════════════════════════════════════════

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

export function renderWithProviders(ui: React.ReactElement, options: any = {}) {
  const { queryClient, renderOptions = {} } = options;
  const qc = queryClient || createTestQueryClient();

  function Wrapper({ children }: any) {
    return (
      <QueryClientProvider client={qc}>
        <ConfirmDialogProvider>{children}</ConfirmDialogProvider>
      </QueryClientProvider>
    );
  }

  return {
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
    queryClient: qc,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// CONTEXT MOCKS
// ═══════════════════════════════════════════════════════════════════════════

export const DEFAULT_WORKSPACE = {
  isDemoMode: false,
  isFree: false,
  isVerified: true,
  nonprofitId: 'np-test-001',
  currentNonprofit: null,
};

export const MOCK_DONATION = {
  id: 'don-001',
  amount: 100.0,
  currency: 'USD',
  donor_name: 'Jane Donor',
  donor_email: 'jane@example.com',
  donor_address: '456 Oak Ave, Donor Town, CA 90211',
  status: 'completed',
  created_at: '2026-03-15T10:00:00Z',
  donation_date: '2026-03-15',
  is_recurring: false,
  payment_method: 'Credit Card',
  campaign: 'Spring 2026',
  tax_deductible_amount: 100.0,
};

export const MOCK_TRANSACTION = {
  id: 'tx-001',
  amount: -250.0,
  description: 'Office Supplies',
  category: 'Operations',
  transaction_type: 'expense',
  transaction_date: '2026-03-10',
  source: 'QuickBooks',
  status: 'finalized',
};
