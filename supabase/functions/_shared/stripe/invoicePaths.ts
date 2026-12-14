// Where a subscription invoice keeps its subscription metadata and its payment,
// across Stripe API versions. An event is rendered in the WEBHOOK ENDPOINT's
// API version, which need not match the client pin in stripeClient.ts, so both
// shapes are read:
//   - Basil (2025-03-31) and later, including the 2026-02-25.clover client pin:
//     invoice.parent.subscription_details.{subscription, metadata} and
//     invoice.payments.data[].payment.{payment_intent, charge}. `payments` is
//     not in the webhook body by default; the handler expands it on a retrieve.
//   - Earlier versions: invoice.subscription_details.metadata,
//     invoice.subscription, invoice.payment_intent, invoice.charge.
// Pure; no Stripe client.

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** A Stripe reference that may arrive as an id or as an expanded object. */
function refId(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  const id = asRecord(value)?.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

function stringMap(value: unknown): Record<string, string> | null {
  const rec = asRecord(value);
  if (!rec) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) if (typeof v === 'string') out[k] = v;
  return Object.keys(out).length > 0 ? out : null;
}

function subscriptionDetails(invoice: Record<string, unknown>): Record<string, unknown> | null {
  return asRecord(asRecord(invoice.parent)?.subscription_details);
}

export function invoiceSubscriptionMetadata(invoice: unknown): Record<string, string> | null {
  const inv = asRecord(invoice);
  if (!inv) return null;
  return (
    stringMap(subscriptionDetails(inv)?.metadata) ??
    stringMap(asRecord(inv.subscription_details)?.metadata)
  );
}

export function invoiceSubscriptionId(invoice: unknown): string | null {
  const inv = asRecord(invoice);
  if (!inv) return null;
  return refId(subscriptionDetails(inv)?.subscription) ?? refId(inv.subscription);
}

export interface InvoicePaymentRefs {
  paymentIntentId: string | null;
  chargeId: string | null;
}

/**
 * The payment that settled the invoice. Among `payments`, a paid entry wins,
 * and the default one among those; the pre-Basil fields are the fallback.
 */
export function invoicePaymentRefs(invoice: unknown): InvoicePaymentRefs {
  const inv = asRecord(invoice);
  if (!inv) return { paymentIntentId: null, chargeId: null };
  const list = asRecord(inv.payments)?.data;
  const entries = (Array.isArray(list) ? list : [])
    .map(asRecord)
    .filter((e): e is Record<string, unknown> => e !== null);
  const paid = entries.filter((e) => e.status === 'paid');
  const pool = paid.length > 0 ? paid : entries;
  const pick = pool.find((e) => e.is_default === true) ?? pool[0] ?? null;
  const payment = asRecord(pick?.payment);
  return {
    paymentIntentId: refId(payment?.payment_intent) ?? refId(inv.payment_intent),
    chargeId: refId(payment?.charge) ?? refId(inv.charge),
  };
}
