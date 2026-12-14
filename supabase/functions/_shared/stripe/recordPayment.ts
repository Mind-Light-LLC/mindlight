// recordPaymentByKind: the single entry point that records a confirmed Stripe
// payment as a donation or an event-ticket order. Both the stripe-webhook
// handler (server-side source of truth) and stripe-api's process-settlement
// (browser fallback) go through here — keep them on this one path.
import Stripe from 'https://esm.sh/stripe@14.14.0?target=deno';
import { amountInDollars, asNumber, asPositiveInteger } from './paymentHelpers.ts';
import { pickGivingAuditMeta, recordDonationPayment } from './donationRecording.ts';
import { recordTicketPayment } from './ticketRecording.ts';

export async function getActualStripeFeeInCents({
  stripe,
  chargeId,
}: {
  stripe: Stripe;
  chargeId?: string | null;
}) {
  const settlement = await getChargeSettlement({ stripe, chargeId });
  return settlement.feeInCents;
}

/**
 * One charge retrieve for both settlement facts the recorder needs: the actual
 * Stripe fee and the payment method the donor actually used (card, cashapp,
 * us_bank_account, link, ...). With multiple rails on Checkout the session no
 * longer implies the method; the charge is the source of truth.
 */
export async function getChargeSettlement({
  stripe,
  chargeId,
}: {
  stripe: Stripe;
  chargeId?: string | null;
}): Promise<{ feeInCents: number | null; paymentMethodType: string | null }> {
  if (!chargeId) return { feeInCents: null, paymentMethodType: null };

  try {
    const charge = await stripe.charges.retrieve(chargeId, {
      expand: ['balance_transaction'],
    });
    const balanceTransaction = charge.balance_transaction as Stripe.BalanceTransaction | null;
    const methodType =
      typeof charge.payment_method_details?.type === 'string'
        ? charge.payment_method_details.type
        : null;
    return {
      feeInCents: typeof balanceTransaction?.fee === 'number' ? balanceTransaction.fee : null,
      paymentMethodType: methodType,
    };
  } catch (error) {
    console.warn('[STRIPE] Could not resolve settlement details for charge', chargeId, error);
    return { feeInCents: null, paymentMethodType: null };
  }
}

/**
 * Resolve the donor identity a checkout actually carried.
 *
 * Every client checkout path (DonationModal one-click + checkout, wallet)
 * sends the signed-in user's profiles.id under `donor_id` and the display name
 * as camelCase `donorName`. Until 2026-08-04 this resolution read only
 * `donor_profile_id`/`profile_id` and `donor_name` (which nothing sends), so
 * donations.profile_id stored NULL even for authenticated donors and no donor
 * could see their own giving. Exported so the contract stays pinned by test.
 */
export function resolveDonorIdentity(
  metadata: Record<string, any> | null | undefined,
  fallbackEmail: string | null = null,
  fallbackName: string | null = null,
): { donorEmail: string | null; donorName: string | null; donorProfileId: string | null } {
  return {
    donorEmail: metadata?.donor_email || fallbackEmail,
    donorName: metadata?.donor_name || metadata?.donorName || fallbackName,
    donorProfileId:
      metadata?.donor_profile_id || metadata?.profile_id || metadata?.donor_id || null,
  };
}

export async function recordPaymentByKind({
  supabase,
  paymentKind,
  nonprofitId,
  amountInCents,
  paymentIntentId,
  checkoutSessionId,
  chargeId,
  paymentMethod,
  metadata = {},
  fallbackEmail = null,
  fallbackName = null,
  source,
  actualStripeFeeInCents = null,
  paymentStatus = 'completed',
  refundStatus = null,
  isRecurring = false,
  recurringInterval = null,
}: {
  supabase: any;
  paymentKind?: string | null;
  nonprofitId: string;
  amountInCents: number;
  paymentIntentId?: string | null;
  checkoutSessionId?: string | null;
  chargeId?: string | null;
  paymentMethod?: string | null;
  metadata?: Record<string, any>;
  fallbackEmail?: string | null;
  fallbackName?: string | null;
  source: string;
  actualStripeFeeInCents?: number | null;
  paymentStatus?: string;
  refundStatus?: string | null;
  isRecurring?: boolean;
  recurringInterval?: string | null;
}) {
  if (paymentKind === 'ticket') {
    if (!metadata?.event_id) {
      throw new Error(`Ticket payment ${paymentIntentId || 'unknown'} missing event_id metadata`);
    }
    const quantity = asPositiveInteger(metadata?.quantity, 1);
    const totalCharged = amountInDollars(amountInCents);
    const explicitUnitPrice = asNumber(metadata?.unit_price, 0);
    const unitPrice =
      explicitUnitPrice > 0 ? explicitUnitPrice : Number((totalCharged / quantity).toFixed(2));

    return recordTicketPayment({
      supabase,
      nonprofitId,
      eventId: metadata?.event_id,
      amountInCents,
      paymentIntentId,
      checkoutSessionId,
      stripeChargeId: chargeId,
      buyerProfileId: metadata?.buyer_profile_id || null,
      buyerEmail: metadata?.buyer_email || fallbackEmail,
      buyerName: metadata?.buyer_name || fallbackName,
      attendeeEmail: metadata?.attendee_email || metadata?.buyer_email || fallbackEmail,
      attendeeName: metadata?.attendee_name || fallbackName,
      quantity,
      unitPrice,
      actualStripeFeeInCents,
      paymentStatus,
      refundStatus,
      metadata,
    });
  }

  const donorIdentity = resolveDonorIdentity(metadata, fallbackEmail, fallbackName);
  return recordDonationPayment({
    supabase,
    nonprofitId,
    amountDollars: amountInDollars(amountInCents),
    paymentIntentId,
    chargeId,
    paymentMethod,
    donorEmail: donorIdentity.donorEmail,
    donorName: donorIdentity.donorName,
    // Stored as donations.profile_id by recordDonationPayment.
    donorProfileId: donorIdentity.donorProfileId,
    campaignId: metadata?.campaign_id || null,
    source,
    auditMeta: pickGivingAuditMeta(metadata || {}),
    isRecurring,
    recurringInterval,
  });
}
