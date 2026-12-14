import {
  buildMoneyDonutSlices,
  MONEY_FOLD_HUE,
  MONEY_SLICE_HUES,
  type MoneyDonutSlice,
} from './moneyDonutModel';

export const VENDOR_SLICE_HUES = MONEY_SLICE_HUES;
export const VENDOR_OTHER_HUE = MONEY_FOLD_HUE;

export type VendorLike = {
  id?: string | null;
  name?: string | null;
  category?: string | null;
  total_spent?: number | null;
};

export type VendorInvoiceLike = {
  vendor_id?: string | null;
  status?: string | null;
  /** Stored integer cents, matching the invoice write contract. */
  amount?: number | null;
  vendors?: { name?: string | null; category?: string | null } | null;
};

export type VendorSlice = MoneyDonutSlice & {
  invoiceCount: number | null;
  isOther: boolean;
};

export type UnverifiedVendorTotal = { key: string; label: string; amountUsd: number };

const positiveCents = (amount: number | null | undefined): amount is number =>
  typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0;

export function buildVendorSlices(
  vendors: readonly VendorLike[],
  invoices: readonly VendorInvoiceLike[],
  topN = 5,
): { slices: VendorSlice[]; totalUsd: number; unverifiedVendors: UnverifiedVendorTotal[] } {
  const vendorById = new Map(vendors.map((vendor) => [vendor.id, vendor]));
  const paidByVendor = new Map<
    string,
    { amountCents: number; invoiceCount: number; label: string; category: string | null }
  >();

  for (const invoice of invoices) {
    const key = invoice.vendor_id;
    if (!key || invoice.status !== 'paid' || !positiveCents(invoice.amount)) continue;
    const vendor = vendorById.get(key) ?? invoice.vendors;
    const prior = paidByVendor.get(key);
    const amountCents = (prior?.amountCents ?? 0) + invoice.amount;
    if (!Number.isSafeInteger(amountCents)) throw new Error('Paid invoice total exceeds precision');
    paidByVendor.set(key, {
      amountCents,
      invoiceCount: (prior?.invoiceCount ?? 0) + 1,
      label: vendor?.name?.trim() || 'Unnamed vendor',
      category: vendor?.category?.trim() || null,
    });
  }

  const entries = [...paidByVendor].map(([key, spend]) => ({
    key,
    label: spend.label,
    category: spend.category,
    amountUsd: spend.amountCents / 100,
  }));
  const { slices } = buildMoneyDonutSlices(entries, topN, 'vendors');
  const totalCents = [...paidByVendor.values()].reduce((sum, spend) => sum + spend.amountCents, 0);
  if (!Number.isSafeInteger(totalCents)) throw new Error('Paid invoice total exceeds precision');
  const unverifiedVendors = vendors.flatMap((vendor, index) => {
    if ((vendor.id && paidByVendor.has(vendor.id)) || !positiveCents(vendor.total_spent)) return [];
    return [
      {
        key: vendor.id || `unverified-${index}`,
        label: vendor.name?.trim() || 'Unnamed vendor',
        amountUsd: vendor.total_spent / 100,
      },
    ];
  });

  return {
    totalUsd: totalCents / 100,
    unverifiedVendors,
    slices: slices.map((slice) => ({
      ...slice,
      invoiceCount: slice.isNeutral ? null : (paidByVendor.get(slice.key)?.invoiceCount ?? null),
      isOther: slice.isNeutral,
    })),
  };
}
