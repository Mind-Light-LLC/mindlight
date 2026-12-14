import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddVendorFormValues } from '../components/AddVendorModal';
import { useVendorsInvoicesSection } from './useVendorsInvoicesSection';

const apiMocks = vi.hoisted(() => ({
  listVendors: vi.fn(),
  listInvoices: vi.fn(),
  listTransactions: vi.fn(),
  createVendor: vi.fn(),
  updateVendor: vi.fn(),
  createInvoice: vi.fn(),
  updateInvoice: vi.fn(),
}));
const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@api/domains/financials', () => ({
  financialsApi: apiMocks,
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMocks,
}));

describe('useVendorsInvoicesSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.listVendors.mockResolvedValue({ data: [], error: null });
    apiMocks.listInvoices.mockResolvedValue({ data: [], error: null });
    apiMocks.listTransactions.mockResolvedValue({ data: [], error: null });
  });

  it('loads vendors and invoices and creates a vendor with toast receipt', async () => {
    apiMocks.createVendor.mockResolvedValue({
      data: { id: 'vendor-1', name: 'Community Print Shop', category: 'supplies' },
      error: null,
    });

    const { result } = renderHook(() => useVendorsInvoicesSection({ nonprofitId: 'org-1' }));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBeNull();

    await act(async () => {
      await result.current.handleAddVendor({
        name: 'Community Print Shop',
        category: 'supplies',
        contact_name: '',
        contact_email: '',
        contact_phone: '',
        payment_terms: 'net_30',
        notes: '',
      } as AddVendorFormValues);
    });

    expect(apiMocks.createVendor).toHaveBeenCalledTimes(1);
    expect(result.current.vendors).toHaveLength(1);
    expect(result.current.selectedVendorId).toBe('vendor-1');
    expect(toastMocks.success).toHaveBeenCalledWith('Vendor created');
  });

  it('prompts organization selection when nonprofitId is undefined', async () => {
    const { result } = renderHook(() => useVendorsInvoicesSection({ nonprofitId: undefined }));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe('Select an organization to load invoices.');
  });
});
