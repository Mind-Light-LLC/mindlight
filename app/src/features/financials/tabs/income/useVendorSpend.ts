import { useQuery } from '@tanstack/react-query';
import { financialsApi } from '@api';
import { buildVendorSlices, type VendorInvoiceLike, type VendorLike } from './vendorSpendModel';

export class IncompleteVendorSpendError extends Error {}

export function useVendorSpend(nonprofitId: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['financials', 'vendor-spend', 'paid-invoices', nonprofitId],
    queryFn: async () => {
      if (!nonprofitId) throw new Error('A workspace is required to read vendor spend');
      const [vendors, invoices] = await Promise.all([
        financialsApi.listVendors(nonprofitId),
        financialsApi.listInvoices(nonprofitId),
      ]);
      if (vendors.error) throw vendors.error;
      if (invoices.error) throw invoices.error;
      if (vendors.hasMore || invoices.hasMore) throw new IncompleteVendorSpendError();
      return buildVendorSlices(
        (vendors.data ?? []) as VendorLike[],
        (invoices.data ?? []) as VendorInvoiceLike[],
      );
    },
    enabled: Boolean(nonprofitId) && enabled,
    staleTime: 0,
    retry: false,
  });
}
