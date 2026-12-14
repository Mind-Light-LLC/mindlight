/**
 * Stripe failure-event handlers (WS3 of plan
 * 2026-06-09-wire-outbox-event-spine-first): payment_intent.payment_failed
 * and charge.dispute.created no longer fall through handleStripeWebhook.
 *
 * Contract: these handlers only RECORD STATE (or emit an unmatched-failure
 * event via the locked public.emit_outbox_event RPC). All reactions (founder
 * alert, analytics mirror) flow through the outbox spine: when a donations
 * row is updated here, the WS1 status trigger emits the outbox event in the
 * same transaction as the update.
 *
 * Testable via the injected StripeFailureStore (no live Stripe or Supabase
 * needed). No `any`. Strict Deno.
 */

/** Truncation cap for provider failure messages persisted into notes/payloads. */
const MESSAGE_MAX = 300;

export function truncateMessage(message: string | null | undefined): string {
  const text = (message ?? '').trim();
  if (text.length === 0) return 'no message provided';
  return text.length > MESSAGE_MAX ? `${text.slice(0, MESSAGE_MAX)}...` : text;
}

/** The slice of a Stripe PaymentIntent these handlers read. */
export interface PaymentIntentFailedShape {
  id: string;
  amount?: number | null;
  currency?: string | null;
  metadata?: Record<string, string> | null;
  receipt_email?: string | null;
  last_payment_error?: { code?: string | null; message?: string | null } | null;
}

/** The slice of a Stripe Dispute these handlers read. */
export interface DisputeCreatedShape {
  id: string;
  charge?: string | null;
  payment_intent?: string | null;
  reason?: string | null;
  amount?: number | null;
  currency?: string | null;
}

export interface EmitOutboxArgs {
  tenantId: string;
  eventType: 'donation.payment_failed' | 'donation.disputed';
  aggregateId: string;
  payload: Record<string, unknown>;
}

/** The slice of a donations row the failure handlers read to guard updates. */
export interface DonationRef {
  id: string;
  status: string | null;
}

/** DB surface the handlers need; Supabase-backed in index.ts, faked in tests. */
export interface StripeFailureStore {
  findDonationByPaymentIntent(paymentIntentId: string): Promise<DonationRef | null>;
  findDonationIdByChargeId(chargeId: string): Promise<string | null>;
  updateDonationStatus(
    donationId: string,
    status: 'failed' | 'disputed',
    note: string,
  ): Promise<void>;
  emitOutboxEvent(args: EmitOutboxArgs): Promise<void>;
}

export type FailureHandlingResult =
  | { handled: 'skipped_ticket' }
  | { handled: 'skipped_already_settled'; donationId: string }
  | { handled: 'donation_updated'; donationId: string }
  | { handled: 'unmatched_event_emitted' };

function centsToDollars(amount: number | null | undefined): number {
  return typeof amount === 'number' && Number.isFinite(amount) ? amount / 100 : 0;
}

/**
 * Donation statuses that already represent a settled outcome: the gift was
 * received (completed), later reversed (refunded / partially_refunded), or is
 * under dispute (disputed). A late or retried `payment_intent.payment_failed`
 * for an earlier attempt on the same PaymentIntent must not overwrite any of
 * these with `failed` — Stripe does not guarantee delivery ordering and may
 * retry deliveries after a transient processing error, and donation rows are
 * only ever created on success, so a matching row in one of these statuses
 * means the money has since settled. `pending` (not yet settled) and `failed`
 * (idempotent) are deliberately NOT in this set.
 */
const SETTLED_FAILURE_STATUSES = new Set([
  'completed',
  'refunded',
  'partially_refunded',
  'disputed',
]);

/**
 * payment_intent.payment_failed: ticket payments are skipped (log-only in
 * v1). For a matching donation row, Stripe does not guarantee delivery
 * ordering and may retry deliveries after a transient processing error, so a
 * late or retried failure event for an earlier attempt can arrive AFTER a
 * later success was recorded. A matching row already in a settled state
 * (completed / refunded / partially_refunded / disputed) is therefore left
 * untouched — flipping a settled gift to failed would fire a spurious
 * donation.payment_failed outbox event (the WS1 AFTER UPDATE status trigger)
 * for money that arrived. A matching row still pending (or already failed,
 * idempotently) is marked failed (the WS1 trigger then emits
 * donation.payment_failed); with no matching row (the common case, since
 * donation rows are only created on success) the event is emitted explicitly
 * via RPC with matched_donation: false.
 */
export async function handlePaymentIntentFailed(
  store: StripeFailureStore,
  pi: PaymentIntentFailedShape,
): Promise<FailureHandlingResult> {
  if (pi.metadata?.payment_kind === 'ticket') {
    return { handled: 'skipped_ticket' };
  }

  const failureCode = pi.last_payment_error?.code ?? null;
  const failureMessage = truncateMessage(pi.last_payment_error?.message);

  const donation = await store.findDonationByPaymentIntent(pi.id);
  if (donation !== null) {
    if (donation.status !== null && SETTLED_FAILURE_STATUSES.has(donation.status)) {
      return { handled: 'skipped_already_settled', donationId: donation.id };
    }
    await store.updateDonationStatus(
      donation.id,
      'failed',
      `Payment failed (${failureCode ?? 'unknown'}): ${failureMessage}`,
    );
    return { handled: 'donation_updated', donationId: donation.id };
  }

  await store.emitOutboxEvent({
    tenantId: pi.metadata?.nonprofit_id ?? '__system__',
    eventType: 'donation.payment_failed',
    aggregateId: pi.id,
    payload: {
      matched_donation: false,
      payment_intent_id: pi.id,
      amount: centsToDollars(pi.amount),
      currency: pi.currency ?? 'usd',
      failure_code: failureCode,
      failure_message: failureMessage,
      donor_email: pi.metadata?.donor_email ?? pi.receipt_email ?? null,
    },
  });
  return { handled: 'unmatched_event_emitted' };
}

/**
 * charge.dispute.created: look up the donation by charge id, falling back to
 * payment intent. A match is marked disputed (the WS1 trigger emits
 * donation.disputed); no match emits the event explicitly. Requires the
 * 20260610120000 constraint widening ('disputed' status).
 */
export async function handleChargeDisputeCreated(
  store: StripeFailureStore,
  dispute: DisputeCreatedShape,
): Promise<FailureHandlingResult> {
  const reason = dispute.reason ?? 'unspecified';

  let donationId: string | null = null;
  if (typeof dispute.charge === 'string' && dispute.charge.length > 0) {
    donationId = await store.findDonationIdByChargeId(dispute.charge);
  }
  if (
    donationId === null &&
    typeof dispute.payment_intent === 'string' &&
    dispute.payment_intent.length > 0
  ) {
    const byPi = await store.findDonationByPaymentIntent(dispute.payment_intent);
    donationId = byPi?.id ?? null;
  }

  if (donationId !== null) {
    await store.updateDonationStatus(donationId, 'disputed', `Dispute opened (${reason})`);
    return { handled: 'donation_updated', donationId };
  }

  await store.emitOutboxEvent({
    tenantId: '__system__',
    eventType: 'donation.disputed',
    aggregateId: dispute.id,
    payload: {
      matched_donation: false,
      dispute_id: dispute.id,
      charge_id: dispute.charge ?? null,
      payment_intent_id: dispute.payment_intent ?? null,
      amount: centsToDollars(dispute.amount),
      currency: dispute.currency ?? 'usd',
      reason,
    },
  });
  return { handled: 'unmatched_event_emitted' };
}

/**
 * Minimal structural view of the Supabase client these handlers need; keeps
 * this module decoupled from the untyped client in stripe-api/index.ts.
 */
export interface MinimalSupabaseClient {
  from(table: string): {
    select(columns: string): {
      eq(
        column: string,
        value: string,
      ): {
        maybeSingle(): PromiseLike<{ data: unknown; error: { message: string } | null }>;
      };
    };
    update(values: Record<string, unknown>): {
      eq(column: string, value: string): PromiseLike<{ error: { message: string } | null }>;
    };
  };
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export function createSupabaseStripeFailureStore(
  supabase: MinimalSupabaseClient,
): StripeFailureStore {
  async function findDonation(column: string, value: string): Promise<DonationRef | null> {
    const { data, error } = await supabase
      .from('donations')
      .select('id, status')
      .eq(column, value)
      .maybeSingle();
    if (error) throw new Error(`donations lookup by ${column} failed: ${error.message}`);
    const row = data as { id?: unknown; status?: unknown } | null;
    if (!row || typeof row.id !== 'string' || row.id.length === 0) return null;
    const status = typeof row.status === 'string' ? row.status : null;
    return { id: row.id, status };
  }

  return {
    findDonationByPaymentIntent: (paymentIntentId) =>
      findDonation('stripe_payment_intent_id', paymentIntentId),
    findDonationIdByChargeId: async (chargeId) =>
      (await findDonation('stripe_charge_id', chargeId))?.id ?? null,

    async updateDonationStatus(donationId, status, note) {
      const { error } = await supabase
        .from('donations')
        .update({ status, note })
        .eq('id', donationId);
      if (error) throw new Error(`donations status update failed: ${error.message}`);
    },

    async emitOutboxEvent(args) {
      const { error } = await supabase.rpc('emit_outbox_event', {
        p_tenant_id: args.tenantId,
        p_event_type: args.eventType,
        p_aggregate_type: 'donation',
        p_aggregate_id: args.aggregateId,
        p_payload: args.payload,
      });
      if (error) throw new Error(`emit_outbox_event failed: ${error.message}`);
    },
  };
}
