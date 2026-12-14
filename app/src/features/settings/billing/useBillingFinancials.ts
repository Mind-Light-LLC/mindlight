import { useEffect, useState } from 'react';
import { financialsApi } from '@api/domains/financials';

export type PaymentMethod = {
  brand?: string;
  last4?: string;
  expMonth?: number;
  expYear?: number;
};

export type Invoice = {
  id: string;
  number?: string;
  date?: string;
  amount?: string;
  status?: string;
  pdfUrl?: string;
};

/** Loads the org's Stripe payment methods + invoices (Billing panel). */
export function useBillingFinancials(stripeCustomerId: string | null | undefined): {
  invoices: Invoice[];
  paymentMethods: PaymentMethod[];
  loading: boolean;
} {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      if (!stripeCustomerId) {
        if (!cancelled) setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [methodsRes, invoicesRes] = await Promise.all([
          financialsApi.getPaymentMethods(stripeCustomerId),
          financialsApi.getInvoices(stripeCustomerId),
        ]);
        if (cancelled) return;
        if (methodsRes?.data && !methodsRes.error) {
          setPaymentMethods(methodsRes.data as PaymentMethod[]);
        }
        if (invoicesRes?.data && !invoicesRes.error) {
          setInvoices(invoicesRes.data as Invoice[]);
        }
      } catch (err) {
        console.error('Failed to fetch financial data:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [stripeCustomerId]);

  return { invoices, paymentMethods, loading };
}
