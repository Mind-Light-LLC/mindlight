// Resolves a paid subscription invoice to what the donation recorder needs:
// the subscription's donation metadata, the PaymentIntent (the donations
// dedupe key) and the charge (fee and payment method). Reads the event body
// first and asks Stripe only for what the body's API version left out
// (invoicePaths.ts says which fields moved in Basil).
import {
  invoicePaymentRefs,
  invoiceSubscriptionId,
  invoiceSubscriptionMetadata,
} from './invoicePaths.ts';

/** The three Stripe reads this needs; the SDK client satisfies it. */
export interface InvoiceStripe {
  subscriptions: { retrieve(id: string): Promise<{ metadata?: unknown }> };
  invoices: { retrieve(id: string, params: { expand: string[] }): Promise<unknown> };
  paymentIntents: { retrieve(id: string): Promise<{ latest_charge?: unknown }> };
}

export interface RecurringInvoice {
  metadata: Record<string, string> | null;
  paymentIntentId: string | null;
  chargeId: string | null;
}

function stringMap(value: unknown): Record<string, string> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) if (typeof v === 'string') out[k] = v;
  return Object.keys(out).length > 0 ? out : null;
}

export async function resolveRecurringInvoice(
  stripe: InvoiceStripe,
  invoice: { id?: unknown; amount_paid?: unknown } & Record<string, unknown>,
): Promise<RecurringInvoice | null> {
  let metadata = invoiceSubscriptionMetadata(invoice);
  const subscriptionId = invoiceSubscriptionId(invoice);
  if (!metadata && subscriptionId) {
    metadata = stringMap((await stripe.subscriptions.retrieve(subscriptionId)).metadata);
  }
  let refs = invoicePaymentRefs(invoice);
  // Not a gift, or nothing was collected (a trial or a fully credited cycle):
  // no payment to look up and nothing to record.
  if (metadata?.payment_kind !== 'donation' || !(Number(invoice.amount_paid) > 0)) {
    return metadata?.payment_kind === 'donation' ? null : { metadata, ...refs };
  }

  if (!refs.paymentIntentId && typeof invoice.id === 'string') {
    // Basil keeps the payment on invoice.payments, which a webhook body does
    // not carry unless expanded.
    refs = invoicePaymentRefs(await stripe.invoices.retrieve(invoice.id, { expand: ['payments'] }));
  }
  if (!refs.paymentIntentId) {
    // The PaymentIntent is the only key the donations unique index dedupes on.
    // Recording without it would write a fresh gift on every Stripe retry.
    throw new Error(`invoice ${String(invoice.id)} paid with no resolvable payment intent`);
  }
  if (!refs.chargeId) {
    const latest = (await stripe.paymentIntents.retrieve(refs.paymentIntentId)).latest_charge;
    refs = { ...refs, chargeId: typeof latest === 'string' ? latest : null };
  }
  return { metadata, ...refs };
}
