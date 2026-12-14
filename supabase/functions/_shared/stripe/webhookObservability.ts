/**
 * Money-path observability helpers for the stripe-api webhook handler.
 *
 * Three jobs, all testable without supabase-js or Stripe:
 *
 *   1. Payment-failure events (payment_intent.payment_failed, charge.failed,
 *      invoice.payment_failed): extract a PII-free detail set (ids, amounts,
 *      failure codes), record the event row, and fire an ops alert on the
 *      first delivery of the event.
 *   2. Successful processing: record the event row with status 'processed'
 *      (the dedup row Stripe retries bounce off).
 *   3. Processing failures: mark the event row 'failed' (incrementing
 *      failure_count), alert ONLY on the first failure of a given event so
 *      retry storms do not spam, and build the HTTP 500 response that makes
 *      Stripe retry. The stripe_webhook_events dedup row plus the unique
 *      constraint on donations.stripe_payment_intent_id make retries safe.
 *
 * PII SAFETY: nothing in this module may copy donor names, emails, or raw
 * Stripe metadata into rows, logs, or alert payloads. Ids, amounts, currency,
 * and Stripe failure codes/outcome messages only.
 *
 * No `any`. Strict Deno.
 */

import type { OpsAlertPayload, OpsAlertSender } from '../opsAlert.ts';

export type { OpsAlertPayload, OpsAlertSender };

/** Stored shape of a stripe_webhook_events row the handler needs back. */
export interface WebhookEventStatusRow {
  event_id: string;
  status: 'processed' | 'failed';
  failure_count: number;
}

/** Row shape written to stripe_webhook_events. */
export interface WebhookEventUpsertRow {
  event_id: string;
  event_type: string;
  status: 'processed' | 'failed';
  payload: Record<string, unknown>;
  processed_at?: string;
  failure_count?: number;
  last_error?: string | null;
  last_failed_at?: string | null;
}

/** Minimal structural store over stripe_webhook_events (fakeable in tests). */
export interface WebhookEventsStore {
  /** Load the recorded row for a Stripe event id, or null when never seen. */
  fetchEvent(eventId: string): Promise<WebhookEventStatusRow | null>;
  /** Insert-or-update the row for this event id. Never throws. */
  upsertEvent(row: WebhookEventUpsertRow): Promise<{ error: { message: string } | null }>;
}

/** The minimal Stripe event envelope shape these helpers read. */
export interface StripeEventLike {
  id: string;
  type: string;
  livemode?: boolean;
  created?: number;
  data?: { object?: Record<string, unknown> | null } | null;
}

export const PAYMENT_FAILURE_EVENT_TYPES = [
  'payment_intent.payment_failed',
  'charge.failed',
  'invoice.payment_failed',
] as const;

export type PaymentFailureEventType = (typeof PAYMENT_FAILURE_EVENT_TYPES)[number];

export function isPaymentFailureEvent(eventType: string): eventType is PaymentFailureEventType {
  return (PAYMENT_FAILURE_EVENT_TYPES as readonly string[]).includes(eventType);
}

/** PII-free details extracted from a payment-failure event. Ids only. */
export interface PaymentFailureDetails {
  event_type: string;
  payment_intent_id: string | null;
  charge_id: string | null;
  invoice_id: string | null;
  subscription_id: string | null;
  customer_id: string | null;
  nonprofit_id: string | null;
  payment_kind: string | null;
  amount_cents: number | null;
  currency: string | null;
  failure_code: string | null;
  decline_code: string | null;
  /** Stripe's outcome message (e.g. "Your card was declined."), truncated. */
  failure_message: string | null;
  attempt_count: number | null;
}

const FAILURE_MESSAGE_MAX_LENGTH = 300;
const PROCESSING_ERROR_MAX_LENGTH = 500;

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function truncate(value: string | null, max: number): string | null {
  if (value === null) return null;
  return value.length > max ? `${value.slice(0, max)}...` : value;
}

/**
 * Extract PII-free failure details from one of the three payment-failure
 * event types. Only ids, amounts, currency, and failure codes are read; the
 * Stripe metadata bag (which carries donor_email / donor_name) is consulted
 * for nonprofit_id and payment_kind ONLY and never copied wholesale.
 */
export function extractPaymentFailureDetails(event: StripeEventLike): PaymentFailureDetails {
  const object = asRecord(event.data?.object) ?? {};
  const metadata = asRecord(object.metadata) ?? {};
  const lastPaymentError = asRecord(object.last_payment_error) ?? {};

  const isInvoice = event.type === 'invoice.payment_failed';
  const isCharge = event.type === 'charge.failed';

  return {
    event_type: event.type,
    payment_intent_id: isCharge
      ? asString(object.payment_intent)
      : isInvoice
        ? asString(object.payment_intent)
        : asString(object.id),
    charge_id: isCharge ? asString(object.id) : asString(object.latest_charge),
    invoice_id: isInvoice ? asString(object.id) : null,
    subscription_id: asString(object.subscription),
    customer_id: asString(object.customer),
    nonprofit_id: asString(metadata.nonprofit_id),
    payment_kind: asString(metadata.payment_kind),
    amount_cents: isInvoice ? asFiniteNumber(object.amount_due) : asFiniteNumber(object.amount),
    currency: asString(object.currency),
    failure_code: isCharge ? asString(object.failure_code) : asString(lastPaymentError.code),
    decline_code: isCharge
      ? asString(object.outcome ? asRecord(object.outcome)?.reason : null)
      : asString(lastPaymentError.decline_code),
    failure_message: truncate(
      isCharge ? asString(object.failure_message) : asString(lastPaymentError.message),
      FAILURE_MESSAGE_MAX_LENGTH,
    ),
    attempt_count: isInvoice ? asFiniteNumber(object.attempt_count) : null,
  };
}

function formatAmount(amountCents: number | null, currency: string | null): string {
  if (amountCents === null) return 'unknown';
  const dollars = (amountCents / 100).toFixed(2);
  return `$${dollars} ${(currency ?? 'usd').toUpperCase()}`;
}

/** Slack payload for a payment-failure event. Ids only, no donor PII. */
export function formatPaymentFailureAlert(details: PaymentFailureDetails): OpsAlertPayload {
  const idLines = [
    details.payment_intent_id ? `payment_intent: ${details.payment_intent_id}` : null,
    details.charge_id ? `charge: ${details.charge_id}` : null,
    details.invoice_id ? `invoice: ${details.invoice_id}` : null,
    details.subscription_id ? `subscription: ${details.subscription_id}` : null,
    details.customer_id ? `customer: ${details.customer_id}` : null,
    details.nonprofit_id ? `nonprofit: ${details.nonprofit_id}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
  const reason = [details.failure_code, details.decline_code, details.failure_message]
    .filter((part): part is string => part !== null)
    .join(' | ');
  return {
    text: `Stripe payment failure: ${details.event_type} (${formatAmount(details.amount_cents, details.currency)})`,
    blocks: [
      { type: 'header', text: { type: 'plain_text', text: 'Money path: payment failure' } },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Event*\n${details.event_type}` },
          {
            type: 'mrkdwn',
            text: `*Amount*\n${formatAmount(details.amount_cents, details.currency)}`,
          },
          { type: 'mrkdwn', text: `*Kind*\n${details.payment_kind ?? 'unknown'}` },
          {
            type: 'mrkdwn',
            text: `*Attempts*\n${details.attempt_count !== null ? String(details.attempt_count) : 'n/a'}`,
          },
        ],
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `*Reason*\n${reason || 'none reported'}` },
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `\`\`\`${idLines || 'no ids'}\`\`\`` },
      },
      {
        type: 'context',
        elements: [{ type: 'mrkdwn', text: 'stripe-api webhook | ids only, no donor PII' }],
      },
    ],
  };
}

/** Slack payload for a webhook processing failure (we return 500, Stripe retries). */
export function formatProcessingFailureAlert(input: {
  eventId: string;
  eventType: string;
  failureCount: number;
  errorMessage: string;
}): OpsAlertPayload {
  return {
    text: `Stripe webhook processing failed (will retry): ${input.eventType} ${input.eventId}`,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: 'Money path: webhook processing failure' },
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Event*\n${input.eventId}` },
          { type: 'mrkdwn', text: `*Type*\n${input.eventType}` },
          { type: 'mrkdwn', text: `*Failure count*\n${input.failureCount}` },
        ],
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `\`\`\`${input.errorMessage || 'unknown error'}\`\`\`` },
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: 'Returned HTTP 500 so Stripe retries. Alerts fire on the first failure only.',
          },
        ],
      },
    ],
  };
}

function baseEventPayload(event: StripeEventLike): Record<string, unknown> {
  return { livemode: event.livemode ?? null, created: event.created ?? null };
}

function errorToMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/**
 * Record a successfully processed event (the idempotency row). Upsert so an
 * event that previously failed flips to 'processed' once a retry succeeds.
 * Recording faults are logged, never thrown: a recorded payment must not turn
 * into a 500 because the bookkeeping row failed.
 */
export async function markWebhookEventProcessed(args: {
  store: WebhookEventsStore;
  event: StripeEventLike;
  payloadExtras?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await args.store.upsertEvent({
    event_id: args.event.id,
    event_type: args.event.type,
    status: 'processed',
    processed_at: new Date().toISOString(),
    payload: { ...baseEventPayload(args.event), ...(args.payloadExtras ?? {}) },
  });
  if (error) {
    console.error('[STRIPE-WEBHOOK] Failed to record webhook event:', error.message);
  }
}

/**
 * Handle one of the three payment-failure events: record the event row
 * (status 'processed': the event itself was handled fine) with the PII-free
 * failure details in the payload, then fire the ops alert. The alert fires
 * only on the FIRST delivery of the event (firstDelivery = no row existed at
 * dedup time) so Stripe redeliveries do not spam the channel.
 */
export async function handlePaymentFailureEvent(args: {
  store: WebhookEventsStore;
  alert: OpsAlertSender;
  event: StripeEventLike;
  firstDelivery: boolean;
}): Promise<{ alerted: boolean; details: PaymentFailureDetails }> {
  const details = extractPaymentFailureDetails(args.event);
  await markWebhookEventProcessed({
    store: args.store,
    event: args.event,
    payloadExtras: { payment_failure: { ...details } },
  });
  let alerted = false;
  if (args.firstDelivery) {
    alerted = await args.alert(formatPaymentFailureAlert(details));
  }
  return { alerted, details };
}

/**
 * Handle a webhook processing failure:
 *   - upsert the event row as 'failed' with an incremented failure_count and
 *     a truncated error message (diagnostics; our errors carry ids, not PII),
 *   - alert only when this is the FIRST failure of the event,
 *   - return the HTTP 500 response so Stripe retries the delivery.
 *
 * Never throws: store and alert faults are absorbed (the 500 must go out).
 */
export async function respondToWebhookProcessingFailure(args: {
  store: WebhookEventsStore;
  alert: OpsAlertSender;
  event: StripeEventLike;
  existingRow: WebhookEventStatusRow | null;
  error: unknown;
}): Promise<{ response: Response; alerted: boolean; failureCount: number }> {
  const priorFailures = args.existingRow?.failure_count ?? 0;
  const failureCount = priorFailures + 1;
  const errorMessage = truncate(errorToMessage(args.error), PROCESSING_ERROR_MAX_LENGTH) ?? '';

  const { error: upsertError } = await args.store.upsertEvent({
    event_id: args.event.id,
    event_type: args.event.type,
    status: 'failed',
    failure_count: failureCount,
    last_error: errorMessage,
    last_failed_at: new Date().toISOString(),
    payload: baseEventPayload(args.event),
  });
  if (upsertError) {
    console.error('[STRIPE-WEBHOOK] Failed to mark webhook event failed:', upsertError.message);
  }

  let alerted = false;
  if (priorFailures === 0) {
    alerted = await args.alert(
      formatProcessingFailureAlert({
        eventId: args.event.id,
        eventType: args.event.type,
        failureCount,
        errorMessage,
      }),
    );
  }

  const response = new Response(
    JSON.stringify({ received: false, error: 'processing_failed', event_id: args.event.id }),
    { status: 500, headers: { 'Content-Type': 'application/json' } },
  );
  return { response, alerted, failureCount };
}
