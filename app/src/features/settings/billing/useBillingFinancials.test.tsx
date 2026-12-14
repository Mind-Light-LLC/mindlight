import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

vi.mock('@api/domains/financials', () => ({
  financialsApi: {
    getPaymentMethods: vi.fn(),
    getInvoices: vi.fn(),
  },
}));

import { financialsApi } from '@api/domains/financials';
import { useBillingFinancials, type PaymentMethod } from './useBillingFinancials';

const SAVED_CARDS: PaymentMethod[] = [
  { id: 'pm_1', brand: 'visa', last4: '4242', expMonth: 12, expYear: 2030 },
  { id: 'pm_2', brand: 'mastercard', last4: '0001', expMonth: 3, expYear: 2028 },
];

describe('useBillingFinancials', () => {
  beforeEach(() => vi.clearAllMocks());

  it('stores the payment-methods response directly as an array (regression: bare array, not { methods: [...] })', async () => {
    // The edge action returns the bare array; the hook must store it verbatim
    // without unwrapping a `.methods` key (the bug stored the wrapper object
    // itself as the "array", so paymentMethods[0] was undefined and
    // .length/.map broke downstream).
    vi.mocked(financialsApi.getPaymentMethods).mockResolvedValue({
      data: SAVED_CARDS,
      error: null,
    });
    vi.mocked(financialsApi.getInvoices).mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useBillingFinancials('cus_123'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(Array.isArray(result.current.paymentMethods)).toBe(true);
    expect(result.current.paymentMethods).toEqual(SAVED_CARDS);
    expect(result.current.paymentMethods).toHaveLength(2);
    expect(result.current.paymentMethods[0]).toEqual(SAVED_CARDS[0]);
  });

  it('renders an empty payment-methods array when none are saved', async () => {
    vi.mocked(financialsApi.getPaymentMethods).mockResolvedValue({ data: [], error: null });
    vi.mocked(financialsApi.getInvoices).mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useBillingFinancials('cus_123'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(Array.isArray(result.current.paymentMethods)).toBe(true);
    expect(result.current.paymentMethods).toEqual([]);
    expect(result.current.paymentMethods).toHaveLength(0);
  });

  it('leaves payment methods empty and does not throw when the API errors', async () => {
    vi.mocked(financialsApi.getPaymentMethods).mockResolvedValue({
      data: null,
      error: { message: 'boom' },
    });
    vi.mocked(financialsApi.getInvoices).mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useBillingFinancials('cus_123'));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(Array.isArray(result.current.paymentMethods)).toBe(true);
    expect(result.current.paymentMethods).toEqual([]);
  });

  it('does not fetch when there is no stripe customer id', async () => {
    const { result } = renderHook(() => useBillingFinancials(null));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(financialsApi.getPaymentMethods).not.toHaveBeenCalled();
    expect(financialsApi.getInvoices).not.toHaveBeenCalled();
    expect(result.current.paymentMethods).toEqual([]);
  });
});
