// Records a completed donation: donations row + financial_transactions ledger
// entry. Canonical recorder used by the webhook handler (server truth) and by
// stripe-api's process-settlement browser fallback via recordPaymentByKind.

async function recordDonationLedger({
  supabase,
  nonprofitId,
  amountDollars,
  campaignId,
  paymentIntentId,
  description,
}: {
  supabase: any;
  nonprofitId: string;
  amountDollars: number;
  campaignId?: string | null;
  paymentIntentId?: string | null;
  description: string;
}) {
  // financial_transactions has no stripe_payment_intent_id column; the payment
  // intent is the row's identity via (nonprofit_id, source, external_id).
  // Insert-if-absent, never overwrite: a retried success event heals a ledger
  // row that never landed, but must not reset a row a later refund or lost
  // dispute already netted (refundEvents.ts) back to the gross gift.
  const { error } = await supabase.from('financial_transactions').upsert(
    {
      nonprofit_id: nonprofitId,
      amount: amountDollars,
      transaction_type: 'income',
      category: 'donation',
      fund_type: campaignId ? 'temporarily_restricted' : 'unrestricted',
      campaign_id: campaignId || null,
      transaction_date: new Date().toISOString().split('T')[0],
      description,
      source: 'stripe',
      external_id: paymentIntentId || null,
      external_type: 'payment_intent',
      status: 'completed',
    },
    { onConflict: 'nonprofit_id,source,external_id', ignoreDuplicates: true },
  );

  // Thrown, not logged: the webhook then marks the event failed and Stripe
  // retries, and the retry reaches this write again through the duplicate
  // path below. Logging it left a gift with no ledger row and nothing to heal it.
  if (error) throw new Error(`financial_transactions ledger write failed: ${error.message}`);
}

export function pickGivingAuditMeta(metadata: Record<string, any>): Record<string, unknown> | null {
  const keys = ['giving_surface', 'giving_layout_variant', 'campaign_entity_sig'] as const;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const v = metadata[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

export async function recordDonationPayment({
  supabase,
  nonprofitId,
  amountDollars,
  paymentIntentId,
  chargeId,
  paymentMethod,
  donorEmail,
  donorName,
  donorProfileId,
  campaignId,
  source,
  auditMeta = null,
  isRecurring = false,
  recurringInterval = null,
}: {
  supabase: any;
  nonprofitId: string;
  amountDollars: number;
  paymentIntentId?: string | null;
  chargeId?: string | null;
  paymentMethod?: string | null;
  donorEmail?: string | null;
  donorName?: string | null;
  donorProfileId?: string | null;
  campaignId?: string | null;
  source: string;
  auditMeta?: Record<string, unknown> | null;
  isRecurring?: boolean;
  recurringInterval?: string | null;
}) {
  const rawPayload =
    auditMeta && typeof auditMeta === 'object' && Object.keys(auditMeta).length > 0
      ? auditMeta
      : null;

  const insertRow: Record<string, unknown> = {
    nonprofit_id: nonprofitId,
    profile_id: donorProfileId || null,
    donor_id: donorProfileId || null,
    amount: amountDollars,
    status: 'completed',
    stripe_payment_intent_id: paymentIntentId || null,
    stripe_charge_id: chargeId || null,
    payment_method: paymentMethod || 'card',
    donor_email: donorEmail || null,
    donor_name: donorName || null,
    campaign: campaignId || null,
    source,
  };
  if (isRecurring) {
    insertRow.is_recurring = true;
    if (recurringInterval) insertRow.recurring_interval = recurringInterval;
  }
  if (rawPayload) insertRow.raw_data = rawPayload;

  const { error } = await supabase.from('donations').insert(insertRow).select('id').single();
  const duplicate = error?.code === '23505';
  if (error && !duplicate) throw error;
  if (duplicate) console.info(`[STRIPE] Donation already exists for PI ${paymentIntentId}`);

  // Also on the duplicate path: the first delivery may have written the gift
  // and then failed the ledger write. Without a payment intent there is no
  // ledger identity to dedupe on, so only a fresh gift writes one.
  if (!duplicate || paymentIntentId) {
    await recordDonationLedger({
      supabase,
      nonprofitId,
      amountDollars,
      campaignId,
      paymentIntentId,
      description: `Donation via ${source}${campaignId ? ' (Restricted to Campaign)' : ''}`,
    });
  }

  return { duplicate };
}
