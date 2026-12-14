// Shared Stripe webhook processor. Mounted by TWO functions:
//   - stripe-webhook (verify_jwt = false): the endpoint registered in the
//     Stripe dashboard. Stripe sends no Supabase JWT, so the gateway must not
//     demand one; auth is the signature check below (fail-closed outside dev).
//   - stripe-api (verify_jwt = true): kept for local-dev `stripe listen`
//     forwarding under `supabase functions serve --no-verify-jwt`. In prod the
//     gateway 401s JWT-less POSTs to it, which is why the dedicated function
//     exists (stripe_webhook_events sat at zero rows until the split).
import { getSupabaseClient } from '../domainRouter.ts';
import { sendOpsAlert } from '../opsAlert.ts';
import { captureEdgeError } from '../edgeErrorReporter.ts';
import { getStripe } from './stripeClient.ts';
import { getChargeSettlement, recordPaymentByKind } from './recordPayment.ts';
import {
  handlePaymentFailureEvent,
  isPaymentFailureEvent,
  markWebhookEventProcessed,
  respondToWebhookProcessingFailure,
} from './webhookObservability.ts';
import { createSupabaseWebhookEventsStore } from './webhookEventsStore.ts';
import {
  createSupabaseStripeFailureStore,
  handleChargeDisputeCreated,
  handlePaymentIntentFailed,
} from './failureEvents.ts';
import { handleChargeDisputeClosed, handleChargeRefunded } from './refundEvents.ts';
import { createSupabaseReversalStore } from './refundStore.ts';
import {
  connectedAccountOf,
  isConnectEventAllowed,
  readSigningSecrets,
  verifyWebhookSignature,
} from './webhookSignature.ts';
import { resolveRecurringInvoice } from './recurringInvoice.ts';
import {
  applyPlanUpgrade,
  applySubscriptionLifecycleUpdate,
  customerIdOf,
  resolveSubscriptionLifecycleUpdate,
  unexpandedSubscriptionProductId,
} from './subscriptionUpgrade.ts';
import { applyTopupPack, readConfirmableTopup } from './topupPack.ts';

// ═══════════════════════════════════════════════════════════════════════════
// STRIPE WEBHOOK HANDLER
// ═══════════════════════════════════════════════════════════════════════════
//
// This is the server-side safety net for payments. Even if the donor's
// browser crashes after paying, Stripe sends this webhook and we record
// the donation. This is the fix for the "browser closes mid-payment" gap.
//
// Events handled:
//   checkout.session.completed       → Record donation from Checkout flow
//   payment_intent.succeeded         → Record donation from PaymentIntent flow
//   invoice.paid                     → Record a recurring donation cycle
//   charge.refunded                  → Refund status + net the ledger row
//   charge.dispute.created / .closed → Disputed, then won (restored) or lost (netted)
//   account.updated (Connect)        → Sync the nonprofit's charges_enabled
//   customer.subscription.*          → Update nonprofit plan status
//   payment_intent.payment_failed    → Record + ops alert (no donor PII)
//   charge.failed                    → Record + ops alert (no donor PII)
//   invoice.payment_failed           → Record + ops alert (subscription billing)
//
// IDEMPOTENCY (Concept 5):
//   1. stripe_webhook_events table tracks processed event IDs
//   2. Unique partial index on donations.stripe_payment_intent_id
//   3. Both layers prevent duplicate recordings even if Stripe retries
//
// FAILURE HANDLING (money-path observability):
//   Processing failures mark the event row 'failed', fire an ops alert on the
//   FIRST failure only, and return HTTP 500 so Stripe retries the delivery.
//   (Previously this returned 200 and silently dropped the event.) Retries
//   are safe: a 'failed' row does not dedup-skip, and the donation unique
//   constraint prevents double recording.
// ═══════════════════════════════════════════════════════════════════════════

export async function handleStripeWebhook(
  req: Request,
  opts: { fnName?: string; supabaseClient?: ReturnType<typeof getSupabaseClient> } = {},
): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const rawBody = await req.text();
  const stripe = getStripe();
  const secrets = readSigningSecrets((name) => Deno.env.get(name));

  let event: any;
  let viaConnect = false;

  // ── Verify Signature ─────────────────────────────────────────────────
  // In production, ALWAYS verify the webhook signature to prevent
  // attackers from sending fake payment events to our endpoint. The platform
  // endpoint and the Connect endpoint each sign with their own secret
  // (webhookSignature.ts); either one authenticates the body.
  if (secrets.platform || secrets.connect) {
    const verified = await verifyWebhookSignature(
      (body, sig, secret) => stripe.webhooks.constructEventAsync(body, sig, secret),
      rawBody,
      req.headers.get('stripe-signature'),
      secrets,
    );
    if (!verified.ok) {
      const missing = verified.reason === 'missing_signature';
      console.error(`[STRIPE-WEBHOOK] Signature rejected: ${verified.reason}`);
      return new Response(
        JSON.stringify({ error: missing ? 'Missing signature' : 'Invalid signature' }),
        { status: 401 },
      );
    }
    event = verified.event;
    viaConnect = verified.source === 'connect';
  } else {
    const env = Deno.env.get('ENVIRONMENT') || '';
    if (env !== 'development') {
      console.error(
        '[STRIPE-WEBHOOK] STRIPE_WEBHOOK_SECRET is not set — rejecting webhook in non-dev environment',
      );
      return new Response(JSON.stringify({ error: 'Webhook secret not configured' }), {
        status: 500,
      });
    }
    console.warn(
      '[STRIPE-WEBHOOK] No STRIPE_WEBHOOK_SECRET set — skipping signature verification (dev only)',
    );
    try {
      event = JSON.parse(rawBody);
    } catch {
      return new Response('Invalid JSON', { status: 400 });
    }
  }

  console.info(`[STRIPE-WEBHOOK] Event: ${event.type} (${event.id})`);

  // A delivery about a connected account acts only on the account lifecycle.
  // Its charges and intents are the account's own and their metadata is
  // theirs to write, so they never reach the recorders below.
  const connectedAccount = connectedAccountOf(event);
  if ((viaConnect || connectedAccount) && !isConnectEventAllowed(event.type)) {
    console.info(`[STRIPE-WEBHOOK] Ignoring Connect event ${event.type} (${event.id})`);
    return new Response(JSON.stringify({ received: true, ignored: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Only build the DB client once the request is authenticated — rejected
  // callers must not cost a client construction on a verify_jwt=false function.
  const supabase = opts.supabaseClient ?? getSupabaseClient();

  // ── Idempotency Check (Concept 5) ────────────────────────────────────
  // Stripe can send the same event multiple times. Skip events we already
  // PROCESSED. Events recorded as 'failed' are allowed through again: we
  // returned 500 for them, Stripe is retrying, and the retry must reprocess.
  const eventsStore = createSupabaseWebhookEventsStore(supabase);
  const existingEventRow = await eventsStore.fetchEvent(event.id);

  if (existingEventRow && existingEventRow.status === 'processed') {
    console.info(`[STRIPE-WEBHOOK] Already processed event ${event.id}, skipping`);
    return new Response(JSON.stringify({ received: true, duplicate: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Set true when a switch case records the event row itself (payment
  // failures attach extra PII-free payload, so they record inline).
  let eventRecordedInCase = false;

  try {
    // ── Handle Event ─────────────────────────────────────────────────
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object;
        if (session.mode === 'payment' && session.metadata?.payment_kind === 'org_usage_topup') {
          if (session.payment_status === 'paid') {
            const topupRead = readConfirmableTopup({
              ...session,
              status: session.status ?? 'complete',
            });
            if (topupRead.ok) {
              await applyTopupPack(supabase, topupRead.topup);
              console.info(
                `[STRIPE-WEBHOOK] Top-up pack ($${topupRead.topup.packUsd}) recorded for ${topupRead.topup.nonprofitId}`,
              );
            } else {
              console.warn(
                `[STRIPE-WEBHOOK] Top-up session ${session.id} skipped: ${topupRead.reason}`,
              );
            }
          } else {
            console.info(
              `[STRIPE-WEBHOOK] Top-up session ${session.id} awaiting settlement (payment_status=${session.payment_status})`,
            );
          }
          break;
        }
        if (session.mode === 'payment' && session.payment_intent) {
          const nonprofitId = session.metadata?.nonprofit_id;
          // Async rails (ACH debit) complete the session with payment_status
          // 'unpaid' while the debit settles; recording waits for
          // checkout.session.async_payment_succeeded so a donation row only
          // ever represents settled funds.
          if (nonprofitId && session.payment_status === 'paid') {
            const pi = await stripe.paymentIntents.retrieve(session.payment_intent as string);
            const chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : null;
            const settlement = await getChargeSettlement({ stripe, chargeId });
            await recordPaymentByKind({
              supabase,
              paymentKind: session.metadata?.payment_kind || 'donation',
              nonprofitId,
              amountInCents: pi.amount || 0,
              paymentIntentId: session.payment_intent,
              checkoutSessionId: session.id,
              chargeId,
              paymentMethod: settlement.paymentMethodType || 'card',
              metadata: session.metadata || {},
              fallbackEmail: session.customer_email || session.customer_details?.email || null,
              fallbackName: session.customer_details?.name || null,
              source: 'stripe_checkout',
              actualStripeFeeInCents: settlement.feeInCents,
            });
          } else if (nonprofitId) {
            console.info(
              `[STRIPE-WEBHOOK] Session ${session.id} completed with payment_status=${session.payment_status}; awaiting async settlement`,
            );
          }
        }
        if (session.mode === 'subscription') {
          // Two very different things arrive as subscription checkouts: SaaS
          // plan upgrades AND recurring donations. A recurring gift must never
          // touch the org's plan_type; its cycles are recorded by invoice.paid.
          if (session.metadata?.payment_kind === 'donation') {
            console.info(
              `[STRIPE-WEBHOOK] Recurring donation started for ${session.metadata?.nonprofit_id} (sub ${session.subscription})`,
            );
            break;
          }
          const nonprofitId = session.metadata?.nonprofit_id;
          const planTier = session.metadata?.plan_tier || 'pro';
          const customerId = customerIdOf(session.customer);
          if (nonprofitId) {
            // Same writer as the signed-in return from Checkout (subscriptionUpgrade.ts).
            await applyPlanUpgrade(supabase, { nonprofitId, planTier, customerId });
            console.info(`[STRIPE-WEBHOOK] Upgraded ${nonprofitId} to ${planTier}`);
          }
        }
        break;
      }

      case 'payment_intent.succeeded': {
        const pi = event.data.object;
        if (pi.metadata?.payment_kind === 'org_usage_topup') {
          // Fulfilled idempotently by checkout.session.completed and confirm-topup-checkout.
          break;
        }
        const nonprofitId = pi.metadata?.nonprofit_id;
        if (nonprofitId) {
          const chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : null;
          const settlement = await getChargeSettlement({ stripe, chargeId });
          await recordPaymentByKind({
            supabase,
            paymentKind: pi.metadata?.payment_kind || 'donation',
            nonprofitId,
            amountInCents: pi.amount || 0,
            paymentIntentId: pi.id,
            chargeId,
            paymentMethod: settlement.paymentMethodType || pi.payment_method_types?.[0] || 'card',
            metadata: pi.metadata || {},
            fallbackEmail: pi.metadata?.donor_email || pi.metadata?.buyer_email || null,
            fallbackName: pi.metadata?.donor_name || pi.metadata?.attendee_name || null,
            source: 'stripe_payment_intent',
            actualStripeFeeInCents: settlement.feeInCents,
          });
        }
        break;
      }

      // A recurring-donation cycle settled. The subscription carries the
      // donation metadata (payment_kind, nonprofit_id, donation_interval);
      // each cycle's invoice has its own PaymentIntent, so the donations
      // unique index dedups naturally. SaaS billing invoices lack the
      // donation payment_kind and fall through untouched.
      case 'invoice.paid': {
        const invoice = event.data.object;

        // Basil-era and older invoice shapes both resolve here (invoicePaths.ts).
        const recurring = await resolveRecurringInvoice(stripe, invoice);
        const meta = recurring?.metadata ?? null;
        if (recurring && meta?.payment_kind === 'donation' && meta.nonprofit_id) {
          const chargeId = recurring.chargeId;
          const settlement = await getChargeSettlement({ stripe, chargeId });
          await recordPaymentByKind({
            supabase,
            paymentKind: 'donation',
            nonprofitId: meta.nonprofit_id,
            amountInCents: invoice.amount_paid || 0,
            paymentIntentId: recurring.paymentIntentId,
            chargeId,
            paymentMethod: settlement.paymentMethodType || 'card',
            metadata: meta,
            fallbackEmail: invoice.customer_email || null,
            fallbackName: invoice.customer_name || null,
            source: 'stripe_recurring',
            actualStripeFeeInCents: settlement.feeInCents,
            isRecurring: true,
            recurringInterval: meta.donation_interval || null,
          });
          console.info(
            `[STRIPE-WEBHOOK] Recurring donation cycle recorded for ${meta.nonprofit_id} (${meta.donation_interval || 'unknown interval'})`,
          );
        }
        break;
      }

      // An async rail (ACH debit) failed after the donor left Checkout. No
      // donation row exists yet (recording waits for settlement), so this is
      // observability only: PII-free ops alert, then the event row is marked
      // processed on the shared path below.
      case 'checkout.session.async_payment_failed': {
        const session = event.data.object;
        const nonprofitId = session?.metadata?.nonprofit_id ?? 'n/a';
        console.warn(
          `[STRIPE-WEBHOOK] Async payment failed for session ${session?.id} (nonprofit=${nonprofitId})`,
        );
        await sendOpsAlert({
          text: `Stripe async donation payment failed: session=${session?.id ?? 'unknown'} nonprofit=${nonprofitId}`,
        });
        break;
      }

      // Refunds and lost disputes net the ledger row (refundEvents.ts, FIN-3).
      case 'charge.refunded': {
        const charge = event.data.object;
        const result = await handleChargeRefunded(createSupabaseReversalStore(supabase), charge);
        console.info(`[STRIPE-WEBHOOK] charge.refunded ${charge?.id}: ${JSON.stringify(result)}`);
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        if (sub.metadata?.payment_kind === 'donation') {
          console.info(
            `[STRIPE-WEBHOOK] Recurring donation subscription ${sub.id} cancelled; org plan unchanged`,
          );
          break;
        }
        const nonprofitId = sub.metadata?.nonprofit_id;
        const customerId =
          typeof sub.customer === 'string'
            ? sub.customer
            : ((sub.customer as { id?: string } | null)?.id ?? null);
        if (nonprofitId) {
          const { error: cancelErr } = await supabase
            .from('nonprofits')
            .update({
              plan_type: 'free',
              subscription_status: 'canceled',
            })
            .eq('id', nonprofitId);
          if (cancelErr) {
            throw new Error(`subscription cancellation sync failed: ${cancelErr.message}`);
          }
        } else if (customerId) {
          const { error: cancelErr } = await supabase
            .from('nonprofits')
            .update({
              plan_type: 'free',
              subscription_status: 'canceled',
            })
            .eq('stripe_customer_id', customerId);
          if (cancelErr) {
            throw new Error(`subscription cancellation sync failed: ${cancelErr.message}`);
          }
        }
        console.info(`[STRIPE-WEBHOOK] Subscription ${sub.id} cancelled - downgraded to free`);
        break;
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object;
        if (sub.metadata?.payment_kind === 'donation') {
          break;
        }
        let productTierFallback: string | null = null;
        const unexpandedProdId = unexpandedSubscriptionProductId(sub);
        if (unexpandedProdId) {
          try {
            const prod = await stripe.products.retrieve(unexpandedProdId);
            productTierFallback =
              typeof prod?.metadata?.tier === 'string' ? prod.metadata.tier : null;
          } catch (prodErr) {
            console.warn(
              `[STRIPE-WEBHOOK] Could not retrieve product ${unexpandedProdId} for subscription ${sub.id}:`,
              prodErr,
            );
          }
        }
        const lifecycleUpdate = resolveSubscriptionLifecycleUpdate(sub, productTierFallback);
        if (lifecycleUpdate) {
          await applySubscriptionLifecycleUpdate(supabase, lifecycleUpdate);
          console.info(
            `[STRIPE-WEBHOOK] Synced subscription ${sub.id}: plan=${lifecycleUpdate.planType ?? 'unchanged'} status=${lifecycleUpdate.subscriptionStatus}`,
          );
          if (
            typeof sub.id === 'string' &&
            lifecycleUpdate.resolvedPlanTier &&
            sub.metadata?.plan_tier &&
            sub.metadata.plan_tier !== lifecycleUpdate.resolvedPlanTier
          ) {
            try {
              await stripe.subscriptions.update(sub.id, {
                metadata: {
                  ...sub.metadata,
                  plan_tier: lifecycleUpdate.resolvedPlanTier,
                },
              });
            } catch (metaErr) {
              console.warn(
                `[STRIPE-WEBHOOK] Non-fatal metadata sync warning on subscription ${sub.id}:`,
                metaErr,
              );
            }
          }
        }
        break;
      }

      // Stripe Connect: a connected account changed (e.g. the nonprofit
      // finished onboarding). Sync `charges_enabled` so donation checkout
      // stops being gated shut. Without this, charges_enabled stays false
      // forever and no nonprofit can ever receive a donation.
      // Stripe delivers this only to a Connect endpoint, which stamps the
      // connected account on the event; the object id is the same account.
      case 'account.updated': {
        const account = event.data.object;
        const accountId = connectedAccount ?? (typeof account?.id === 'string' ? account.id : null);
        if (accountId) {
          const { error: acctErr } = await supabase
            .from('nonprofits')
            .update({ charges_enabled: account?.charges_enabled === true })
            .eq('stripe_account_id', accountId);
          // Thrown so Stripe retries: a lost sync leaves checkout gated shut.
          if (acctErr) throw new Error(`account.updated sync failed: ${acctErr.message}`);
          console.info(
            `[STRIPE-WEBHOOK] account ${accountId} charges_enabled=${account?.charges_enabled === true}`,
          );
        }
        break;
      }

      // ── Payment failures (money-path observability + outbox spine) ──
      // Business-critical visibility for a donations platform: record the
      // event (PII-free ids/codes in the payload) and fire an ops alert on
      // the first delivery only. Donor PII never enters logs or alerts.
      case 'payment_intent.payment_failed':
      case 'charge.failed':
      case 'invoice.payment_failed': {
        if (isPaymentFailureEvent(event.type)) {
          const { details } = await handlePaymentFailureEvent({
            store: eventsStore,
            alert: sendOpsAlert,
            event,
            firstDelivery: existingEventRow === null,
          });
          eventRecordedInCase = true;
          console.info(
            `[STRIPE-WEBHOOK] Payment failure recorded: ${event.type} pi=${details.payment_intent_id ?? 'n/a'} nonprofit=${details.nonprofit_id ?? 'n/a'}`,
          );
        }
        // Outbox spine (WS3): donation rows exist only for successes, so the
        // common case emits an unmatched donation.payment_failed via the
        // locked RPC; a matching row that is still pending (or already failed
        // idempotently) is marked failed and the WS1 status trigger emits in
        // the same transaction. A matching row already settled
        // (completed/refunded/partially_refunded/disputed) is left alone:
        // Stripe does not order deliveries, so a late or retried failure event
        // for an earlier attempt must not flip a settled gift (the founder
        // alert + analytics mirror ride the status-trigger event).
        if (event.type === 'payment_intent.payment_failed') {
          const pi = event.data.object;
          const result = await handlePaymentIntentFailed(
            createSupabaseStripeFailureStore(supabase),
            pi,
          );
          console.info(
            `[STRIPE-WEBHOOK] payment_intent.payment_failed ${pi?.id}: outbox ${result.handled}`,
          );
        }
        break;
      }

      // A donor disputed a charge. Mark the donation disputed (constraint
      // widened by 20260610120000); the WS1 trigger emits donation.disputed.
      case 'charge.dispute.created': {
        const dispute = event.data.object;
        const result = await handleChargeDisputeCreated(
          createSupabaseStripeFailureStore(supabase),
          dispute,
        );
        console.info(`[STRIPE-WEBHOOK] charge.dispute.created ${dispute?.id}: ${result.handled}`);
        break;
      }

      // The dispute settled: won restores the gift, lost nets the ledger row.
      case 'charge.dispute.closed': {
        const dispute = event.data.object;
        const result = await handleChargeDisputeClosed(
          createSupabaseReversalStore(supabase),
          dispute,
        );
        console.info(
          `[STRIPE-WEBHOOK] charge.dispute.closed ${dispute?.id} (${dispute?.status}): ${JSON.stringify(result)}`,
        );
        break;
      }

      default:
        console.info(`[STRIPE-WEBHOOK] Unhandled event type: ${event.type}`);
    }

    // ── Record that we processed this event ───────────────────────────
    if (!eventRecordedInCase) {
      await markWebhookEventProcessed({ store: eventsStore, event });
    }
  } catch (err) {
    // Report to Sentry/structured logs, then mark the event row 'failed',
    // ops-alert on the FIRST failure only, and return HTTP 500 so Stripe
    // retries the delivery. (Previous behavior returned 200 here, which made
    // Stripe drop the event forever and silently lost recorded payments.)
    await captureEdgeError(err, {
      fn: opts.fnName ?? 'stripe-webhook',
      code: 'WEBHOOK_PROCESSING_ERROR',
      eventType: (event as { type?: string })?.type ?? null,
      eventId: (event as { id?: string })?.id ?? null,
    });
    const { response } = await respondToWebhookProcessingFailure({
      store: eventsStore,
      alert: sendOpsAlert,
      event,
      existingRow: existingEventRow,
      error: err,
    });
    return response;
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
