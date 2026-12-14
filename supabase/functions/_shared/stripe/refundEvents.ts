/**
 * Money that leaves after a gift was recorded: charge.refunded (full or
 * partial) and charge.dispute.closed. Both used to touch `donations.status`
 * only, so the `financial_transactions` income row kept counting money the
 * organization no longer had (FIN-3), a partial refund kept no amount, and a
 * won dispute left the gift reading `disputed` forever.
 *
 * The ledger row is NETTED IN PLACE rather than offset by a negative row:
 * src/lib/financial.ts sums income with Math.abs, so a negative reversal would
 * ADD to revenue. The original row's `amount` becomes gross minus what left,
 * and `reconciliation_meta` keeps the gross and the deductions so the books
 * can show both. The donation row keeps its gross `amount` (it is the gift)
 * and records the deductions in its own `reconciliation_meta`.
 *
 * Every write checks its error and throws, so the webhook marks the event
 * failed and Stripe retries. Testable through the injected store. No `any`.
 */

export interface RefundedChargeShape {
  id: string;
  payment_intent?: string | null;
  amount_refunded?: number | null;
  refunded?: boolean | null;
  metadata?: Record<string, string> | null;
}

export interface DisputeClosedShape {
  id: string;
  charge?: string | null;
  payment_intent?: string | null;
  status?: string | null;
  reason?: string | null;
  amount?: number | null;
}

export interface DonationMoneyRow {
  id: string;
  nonprofitId: string;
  /** Gross gift, dollars, as recorded. */
  amount: number;
  status: string | null;
  paymentIntentId: string | null;
  meta: Record<string, unknown>;
}

export interface DonationMoneyPatch {
  status: 'completed' | 'refunded' | 'partially_refunded';
  note: string;
  meta: Record<string, unknown>;
}

export interface ReversalStore {
  findDonation(ref: {
    chargeId?: string | null;
    paymentIntentId?: string | null;
  }): Promise<DonationMoneyRow | null>;
  updateDonation(id: string, patch: DonationMoneyPatch): Promise<void>;
  /**
   * Set the gift's income row to `net`, merging `meta` into its
   * reconciliation_meta. Returns false when no ledger row exists for it.
   */
  netLedgerRow(args: {
    nonprofitId: string;
    paymentIntentId: string;
    net: number;
    status: 'completed' | 'refunded';
    meta: Record<string, unknown>;
  }): Promise<boolean>;
  /** Ticket orders and tickets keyed by the payment intent (unchanged behavior). */
  updateTicketRefund(
    paymentIntentId: string,
    isFull: boolean,
    refundedDollars: number,
  ): Promise<void>;
}

export type ReversalResult =
  | { handled: 'donation_updated'; donationId: string; ledger: 'netted' | 'missing' | 'unchanged' }
  | { handled: 'no_donation' };

const cents = (v: number | null | undefined) =>
  typeof v === 'number' && Number.isFinite(v) ? v : 0;
const dollars = (c: number) => Math.round(c) / 100;
const round2 = (n: number) => Math.round(n * 100) / 100;
const today = () => new Date().toISOString().split('T')[0];

function metaNumber(meta: Record<string, unknown>, key: string): number {
  const v = meta[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** What is still the organization's after refunds and a lost dispute. */
function netOf(gross: number, refunded: number, disputeLost: number): number {
  return Math.max(0, round2(gross - refunded - disputeLost));
}

async function applyNet(
  store: ReversalStore,
  donation: DonationMoneyRow,
  meta: Record<string, unknown>,
): Promise<'netted' | 'missing' | 'unchanged'> {
  if (!donation.paymentIntentId) return 'unchanged';
  const refunded = metaNumber(meta, 'refunded_amount');
  const lost = metaNumber(meta, 'dispute_lost_amount');
  const net = netOf(donation.amount, refunded, lost);
  const ok = await store.netLedgerRow({
    nonprofitId: donation.nonprofitId,
    paymentIntentId: donation.paymentIntentId,
    net,
    status: net === 0 ? 'refunded' : 'completed',
    meta: { gross_amount: donation.amount, refunded_amount: refunded, dispute_lost_amount: lost },
  });
  return ok ? 'netted' : 'missing';
}

/**
 * charge.refunded. `amount_refunded` is cumulative on the charge, so a
 * second partial refund overwrites the first rather than adding to it, which
 * keeps a retried event idempotent.
 */
export async function handleChargeRefunded(
  store: ReversalStore,
  charge: RefundedChargeShape,
): Promise<ReversalResult> {
  const refundedDollars = dollars(cents(charge.amount_refunded));
  const isFull = charge.refunded === true;
  const pi = typeof charge.payment_intent === 'string' ? charge.payment_intent : null;

  if (pi) await store.updateTicketRefund(pi, isFull, refundedDollars);

  const donation = await store.findDonation({ chargeId: charge.id, paymentIntentId: pi });
  if (!donation) {
    const kind = charge.metadata?.payment_kind ?? 'donation';
    if (charge.metadata?.nonprofit_id && kind === 'donation') {
      // A gift refunded before its succeeded event was recorded (Stripe does
      // not order deliveries). Fail so the retry finds the row; dropping it
      // would leave the full gift on the books.
      throw new Error(`charge.refunded for ${charge.id} arrived before its donation was recorded`);
    }
    return { handled: 'no_donation' };
  }

  const meta = { ...donation.meta, refunded_amount: refundedDollars };
  await store.updateDonation(donation.id, {
    status: isFull ? 'refunded' : 'partially_refunded',
    note: `Refunded $${refundedDollars.toFixed(2)} on ${today()}`,
    meta,
  });
  const ledger = await applyNet(store, donation, meta);
  return { handled: 'donation_updated', donationId: donation.id, ledger };
}

/**
 * charge.dispute.closed. Won (or a warning closed): the money came back, so a
 * gift still reading `disputed` returns to what its refunds say. Lost: the
 * disputed amount left for good; the gift reads `refunded` and the ledger is
 * netted. donations_status_check has no `lost`, and `refunded` is what the
 * organization's books need: the money is gone.
 */
export async function handleChargeDisputeClosed(
  store: ReversalStore,
  dispute: DisputeClosedShape,
): Promise<ReversalResult> {
  const donation = await store.findDonation({
    chargeId: dispute.charge ?? null,
    paymentIntentId: dispute.payment_intent ?? null,
  });
  if (!donation) return { handled: 'no_donation' };

  const outcome = dispute.status ?? 'unknown';
  const reason = dispute.reason ?? 'unspecified';

  if (outcome === 'lost') {
    const lost = dollars(cents(dispute.amount));
    const meta = { ...donation.meta, dispute_lost_amount: lost, dispute_id: dispute.id };
    await store.updateDonation(donation.id, {
      status: 'refunded',
      note: `Dispute lost (${reason}): $${lost.toFixed(2)} returned to the donor on ${today()}`,
      meta,
    });
    const ledger = await applyNet(store, donation, meta);
    return { handled: 'donation_updated', donationId: donation.id, ledger };
  }

  if ((outcome === 'won' || outcome === 'warning_closed') && donation.status === 'disputed') {
    const refunded = metaNumber(donation.meta, 'refunded_amount');
    await store.updateDonation(donation.id, {
      status: refunded > 0 ? 'partially_refunded' : 'completed',
      note: `Dispute ${outcome === 'won' ? 'won' : 'closed'} (${reason}) on ${today()}`,
      meta: { ...donation.meta, dispute_id: dispute.id, dispute_outcome: outcome },
    });
  }
  return { handled: 'donation_updated', donationId: donation.id, ledger: 'unchanged' };
}
