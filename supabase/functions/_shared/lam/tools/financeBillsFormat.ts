/**
 * Wording for the finance bills change cards (vendors, vendor invoices, expense
 * requests). Each formatter turns one stored value into the words a person sees on
 * the "from -> to" approval card, so the stored value and the proposed value read
 * the same way.
 *
 * The option lists mirror what a person picks from by hand in Finance, Spending
 * (`src/features/financials/tabs/spending/VendorsInvoicesSection/constants.ts`).
 * The database has no CHECK on these columns (schema attestation 2026-11-25), so
 * an unknown stored value is shown as it is, never hidden or renamed.
 *
 * Amounts on `vendor_invoices.amount` and `expense_requests.amount` are integer
 * cents, the unit the Spending workbenches write.
 *
 * Pure. No `any`, no em dashes.
 */

import type { ChangeScalar } from '../../world-model/registry/staleCheck.ts';

export const VENDOR_CATEGORIES = [
  'professional_services',
  'creative_services',
  'technology',
  'food_catering',
  'facilities',
  'office_supplies',
  'insurance',
  'printing_marketing',
  'travel',
  'other',
] as const;

export const PAYMENT_TERMS = ['due_on_receipt', 'net_15', 'net_30', 'net_60'] as const;

export const W9_STATUSES = ['not_collected', 'requested', 'on_file', 'expired'] as const;

const LABELS: Readonly<Record<string, string>> = {
  professional_services: 'Professional services',
  creative_services: 'Creative and media',
  technology: 'Technology and software',
  food_catering: 'Food and catering',
  facilities: 'Facilities and maintenance',
  office_supplies: 'Office and supplies',
  insurance: 'Insurance',
  printing_marketing: 'Printing and marketing',
  travel: 'Travel and transport',
  other: 'Other',
  due_on_receipt: 'Due on receipt',
  net_15: 'Net 15',
  net_30: 'Net 30',
  net_60: 'Net 60',
  not_collected: 'Not collected',
  not_requested: 'Not requested',
  requested: 'Requested',
  on_file: 'On file',
  received: 'Received',
  verified: 'Verified',
  expired: 'Expired',
};

const STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: 'Draft',
  pending: 'Waiting for approval',
  submitted: 'Submitted',
  under_review: 'Changes requested',
  approved: 'Approved',
  rejected: 'Rejected',
  scheduled: 'Scheduled',
  paid: 'Marked paid',
  reimbursed: 'Reimbursed',
  overdue: 'Overdue',
};

function text(value: ChangeScalar): string | null {
  if (value === null) return null;
  const out = String(value).trim();
  return out.length > 0 ? out : null;
}

/** Free text, or "Not set" when empty. */
export function plainText(value: ChangeScalar): string {
  return text(value) ?? 'Not set';
}

/** A known option label, else the stored value as it is. */
export function optionLabel(value: ChangeScalar): string {
  const raw = text(value);
  if (raw === null) return 'Not set';
  return LABELS[raw] ?? raw;
}

/** A bill or request status in plain words. */
export function billStatus(value: ChangeScalar): string {
  const raw = text(value);
  if (raw === null) return 'Not set';
  return STATUS_LABELS[raw] ?? raw;
}

/** Integer cents as US dollars, e.g. 125000 -> "$1,250.00". */
export function cents(value: ChangeScalar): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return plainText(value);
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(value));
  const dollars = Math.floor(abs / 100).toLocaleString('en-US');
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** A YYYY-MM-DD date as "Dec 15, 2026"; anything else as it is. */
export function calendarDate(value: ChangeScalar): string {
  const raw = text(value);
  if (raw === null) return 'Not set';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!match) return raw;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${month} ${Number(match[3])}, ${match[1]}` : raw;
}
