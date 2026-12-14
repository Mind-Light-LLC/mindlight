import type { GivingInterval } from '@api/domains/publicGiving';

export const STRIPE_PERCENT = 0.029;
export const STRIPE_FLAT = 0.3;
/** Stripe US ACH Direct Debit: 0.8%, capped at $5 per payment. */
export const ACH_PERCENT = 0.008;
export const ACH_CAP = 5;

export const PRESET_AMOUNTS = [25, 50, 100, 250, 1000];

export type FeeMethod = 'card' | 'ach';

const toCents = (dollars: number): number => Math.round(dollars * 100) / 100;

/**
 * What a donor adds so the organization nets the gift once processing is taken
 * out. Stripe charges its percentage on the TOTAL, including the added amount,
 * so the fee is grossed up rather than taken on the gift alone: for a card,
 * total = (gift + 0.30) / (1 - 0.029). Taking 2.9% of the gift alone left the
 * organization a few cents short on every covered gift.
 *
 * ACH is 0.8% of the total, capped at $5. The modal hands off to Stripe
 * Checkout, where the donor picks card or bank after this number is fixed, so
 * the modal quotes the card figure (the higher of the two).
 */
export const calculateFee = (amount: number, method: FeeMethod = 'card'): number => {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (method === 'ach') {
    return toCents(Math.min((amount * ACH_PERCENT) / (1 - ACH_PERCENT), ACH_CAP));
  }
  return toCents((amount + STRIPE_FLAT) / (1 - STRIPE_PERCENT) - amount);
};

/**
 * Copy is held to what the code does TODAY. Every gift is a destination charge
 * with no application fee, so the organization receives the whole charged
 * amount and Mind Light pays Stripe's processing cost. Nothing is deducted from
 * a gift either way, and covering the fee adds to what the organization gets.
 * The old "A fee will be deducted" line was false. If the charge model changes
 * (who bears the fee is an open decision), this copy changes with it.
 */
export function coverFeeCopy(coverFee: boolean, fee: number, finalAmount: number) {
  return {
    label: `Add $${fee.toFixed(2)} to cover card processing`,
    detail: coverFee
      ? `All $${finalAmount.toFixed(2)} goes to the organization.`
      : 'Your full gift goes to the organization.',
  };
}

/**
 * Gift cadences offered in this modal.
 *
 * Deliberately identical to the hosted campaign giving page
 * (`components/GivingCampaignSections.tsx`) so the two public rails offer the
 * same choices, and identical to the Edge allowlist that validates them
 * (`isDonationInterval` in `supabase/functions/_shared/stripeDonationCheckout.ts`,
 * reached through the `donation-checkout` action). Three copies of one list is
 * one too many; if a fourth cadence is ever added, change it here and in
 * `GIVING_INTERVALS`, and let the Edge validator reject anything unlisted.
 */
export const FREQUENCY_OPTIONS: ReadonlyArray<{ value: GivingInterval; label: string }> = [
  { value: 'once', label: 'Once' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];

/** Trailing phrase for the confirm button, so the donor reads the commitment. */
export const FREQUENCY_SUFFIX: Record<GivingInterval, string> = {
  once: '',
  monthly: ' every month',
  quarterly: ' every quarter',
  yearly: ' every year',
};
