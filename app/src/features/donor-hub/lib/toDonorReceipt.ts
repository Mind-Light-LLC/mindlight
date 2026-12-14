import type { DonorDonationRow } from '../types';

/**
 * Donor-side mirror of `toReceipt` in
 * `src/features/financials/tabs/ReceiptsDonorsTab.tsx`: maps a donor's own
 * donation row to the shape `generateDonationReceiptPDF` reads. The donee is
 * the nonprofit, derived from the same row's `nonprofits` join
 * (`address` maps from the DB column `mailing_address`).
 */

export interface DonorReceiptInput {
  id: string | null;
  receipt_number: string;
  amount: number;
  currency: string;
  created_at: string | null;
  donation_date: string | null;
  donor_name: string | null;
  donor_email: string | null;
  payment_method: string | null;
  stripe_payment_id: string | null;
  tax_deductible_amount: number;
  tax_year: number | null;
  nonprofit_name: string | null;
  nonprofit_ein: string | null;
  nonprofit_address: string | null;
}

export interface DonorReceiptDonee {
  id: string;
  name: string | null;
  ein: string | null;
  address: string | null;
}

export function toDonorReceipt(row: DonorDonationRow): DonorReceiptInput {
  const donationDate = row.received_date || row.created_at || null;
  const amount = Number(row.amount) || 0;
  return {
    id: row.id ?? null,
    receipt_number: row.id
      ? `ML-${row.id.replace(/-/g, '').slice(0, 10).toUpperCase()}`
      : 'ML-RECEIPT',
    amount,
    currency: row.currency || 'usd',
    created_at: row.created_at ?? null,
    donation_date: donationDate,
    donor_name: row.donor_name ?? null,
    donor_email: row.donor_email ?? null,
    payment_method: row.payment_method ?? null,
    stripe_payment_id: row.stripe_payment_intent_id ?? null,
    tax_deductible_amount: row.deductible_amount ?? amount,
    tax_year: donationDate ? new Date(donationDate).getFullYear() : null,
    nonprofit_name: row.nonprofits?.name ?? null,
    nonprofit_ein: row.nonprofits?.ein ?? null,
    nonprofit_address: row.nonprofits?.mailing_address ?? null,
  };
}

/** Donee block for the PDF and its export tracking; null-safe on a missing join. */
export function doneeFromRow(row: DonorDonationRow): DonorReceiptDonee {
  return {
    id: row.nonprofit_id,
    name: row.nonprofits?.name ?? null,
    ein: row.nonprofits?.ein ?? null,
    address: row.nonprofits?.mailing_address ?? null,
  };
}
