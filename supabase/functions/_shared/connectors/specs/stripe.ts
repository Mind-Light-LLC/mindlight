/**
 * Stripe, as a connector spec.
 *
 * ── What executes this, and why it is not `fetchAll` ─────────────────────────
 *
 * Every other spec is walked by the `rest_api_key` transport runtime. Stripe is
 * not, and that is deliberate: the official SDK owns auth, idempotency keys and
 * the `stripeAccount` header that scopes a read to the connected organization,
 * and re-implementing those against raw HTTP to satisfy a shape would trade a
 * solved problem for an unsolved one. **The executor is
 * `_shared/stripe/listWalk.ts`**, the SDK-shaped twin of `fetchAll`: it walks
 * `has_more` / `starting_after` and reuses the runtime's PURE retry decisions
 * (`decideRetry`, `parseRetryAfter`), so the 429 policy is written once for
 * every connector including this one.
 *
 * So this file is a description that a reviewer can hold the walker against,
 * not a second implementation of it. `connector-stripe-spec.test.ts` pins the
 * agreement in both directions: the declared page size is the walker's default,
 * and the declared paging drives a stubbed three-page list to completion.
 *
 * ── Why a new paging field exists because of this connector ──────────────────
 *
 * Stripe's cursor is not in the response body. `starting_after` takes the id of
 * the LAST OBJECT on the page, and the walk ends on `has_more: false`, usually
 * on a completely full page. `PageSpec` could not say that: `cursorPath`
 * assumes the response names its own continuation. The two ways to fake it were
 * both lies (`style: 'none'` about a paged endpoint, or a `cursorPath` naming a
 * field that does not exist), so `cursorFrom: 'last_item_id'` and `morePath`
 * were added to `types.ts` and taught to `paging.ts` in this cell. Nothing in
 * `restApiKey.ts` changed.
 *
 * ── Where the source paths come from ─────────────────────────────────────────
 *
 * Read off the live Stripe code, not vendor docs: `stripe-api`'s `list-payouts`
 * for the walk, `_shared/stripe/webhookHandler.ts` and `recordPayment.ts` /
 * `donationRecording.ts` for what a gift is built from, and the customer
 * create/list calls in `stripe-api` for the constituent. Where Stripe genuinely
 * carries no value the field says so under `unmapped` with a real sentence,
 * per the completeness rule `defineConnector` enforces.
 *
 * ── What is deliberately absent ──────────────────────────────────────────────
 *
 * No endpoint declares `since`. Stripe filters with `created[gte]`, but the
 * executor is `listWalk`, whose filters live in the caller's closure, so
 * declaring one here would claim an incremental filter that nothing applies.
 *
 * No `writeOperations`. Stripe's writes in this product (customers, payment
 * intents, checkout sessions) are the donation and billing path, not connector
 * write-out, and `PROVIDER_DEFINITIONS.stripe` correctly declares none.
 */
import { defineConnector } from '../defineConnector.ts';

/**
 * Every Stripe list pages identically, so the declaration is shared.
 *
 * `size: 100` is Stripe's own per-page maximum AND `listWalk.DEFAULT_PAGE_SIZE`;
 * a test asserts the two stay equal rather than trusting this comment.
 */
const STRIPE_PAGE = {
  style: 'cursor',
  param: 'starting_after',
  cursorFrom: 'last_item_id',
  morePath: 'has_more',
  sizeParam: 'limit',
  size: 100,
} as const;

export const stripeSpec = defineConnector({
  slug: 'stripe',
  name: 'Stripe',
  vendor: 'Stripe',
  // The SDK is constructed with one platform secret key and reads a connected
  // organization's data through the `stripeAccount` option, which is why this
  // is `rest_api_key` and not `rest_oauth` even though onboarding is Connect.
  transport: 'rest_api_key',
  // Name only, never a value. Resolved from the edge secret store.
  credentials: ['STRIPE_SECRET_KEY'],
  endpoints: {
    // The only list walked today: `stripe-api`'s `list-payouts` drives it
    // through `walkStripeList`. It used to be `payouts.list({ limit: 20 })`
    // with no `has_more` check, which is the truncation this whole file
    // documents the end of. No entity maps from it: a payout is a settlement
    // of many gifts, not a canonical record we mirror.
    payouts: {
      path: 'v1/payouts',
      page: STRIPE_PAGE,
      itemsPath: 'data',
    },
    // The gift feed. `payment_intent.succeeded` is the donation recorder's
    // primary event and `donations.stripe_payment_intent_id` is the row's
    // identity, so the PaymentIntent is what this product treats as the gift.
    // The charge behind it is retrieved for settlement facts (the actual fee
    // and the rail the donor used); it is a `retrieve`, not a list, so it is
    // not an endpoint here.
    payment_intents: {
      path: 'v1/payment_intents',
      page: STRIPE_PAGE,
      itemsPath: 'data',
    },
    // The constituent feed.
    customers: {
      path: 'v1/customers',
      page: STRIPE_PAGE,
      itemsPath: 'data',
    },
  },
  entities: {
    gift: {
      from: 'payment_intents',
      map: {
        external_id: 'id',
        // Stripe sends integer minor units (2500 is $25.00). The path reads
        // them; `transforms` below converts them to the canonical dollars,
        // exactly as the live recorder does: `webhookHandler.ts` passes
        // `pi.amount` as `amountInCents` and `recordPayment.ts` writes
        // `amountInDollars(amountInCents)`, a divide by 100. This used to be a
        // bare path on the claim that minor units WERE the canonical unit,
        // which would have written a $25 gift as $2,500.
        amount: 'amount',
        // Unix epoch SECONDS. Every consumer in the repo already multiplies by
        // 1000 (`new Date(p.created * 1000)` in `list-payouts`); there is no
        // named transform for epoch seconds and inventing one in this cell
        // would be a shared-registry change nothing else needs yet.
        created_at: 'created',
        currency: 'currency',
        // 'succeeded' | 'processing' | 'requires_payment_method' | ...
        // Decoding that to the canonical completed/pending split is the
        // recorder's job: it writes 'completed' on payment_intent.succeeded.
        status: 'status',
        // `recordPaymentByKind` reads exactly this key off the intent metadata.
        campaign: 'metadata.campaign_id',
        // The intent's own declared rail. The webhook prefers the charge's
        // `payment_method_details.type` when the charge resolves, because with
        // several rails on Checkout the intent no longer implies the method;
        // this is the value that survives when it does not.
        payment_method: 'payment_method_types.0',
        // The donor link. A PaymentIntent names its Customer here, and the
        // constituent entity below walks `v1/customers` keyed on that same
        // `id`, so the two sides join without translation. Null on a guest
        // checkout that created no Customer, and such a gift lands
        // unattributed by the vendor's own shape rather than by ours.
        constituent_external_id: 'customer',
      },
      transforms: {
        amount: 'minorUnitsToMajor',
      },
      unmapped: {
        appeal:
          'Stripe has no appeal concept and no checkout path in this product writes one into metadata, so there is nothing to read',
        fund: 'restriction is derived after the fact, not carried by Stripe: the ledger writes temporarily_restricted when a campaign id is present and unrestricted otherwise',
        deductible_amount:
          'Stripe knows what was charged, never the fair market value of anything the donor received, so the deductible figure is a receipting decision made outside the payment',
        deposited_amount:
          'what actually lands in the bank is a payout and balance-transaction figure net of fees, not a field on the PaymentIntent',
        received_date:
          'created already feeds created_at, and settlement is a balance-transaction fact (available_on) that the intent does not carry',
        source_updated_at:
          'Stripe objects carry only created; nothing on a PaymentIntent records a later modification, so there is no update watermark to read',
        recurring_series_id:
          'a subscription-raised PaymentIntent points at its invoice, and the subscription id is a field on that invoice rather than on the intent itself',
      },
    },
    constituent: {
      from: 'customers',
      map: {
        external_id: 'id',
        // Arrives as the constant 'customer' on every object, exactly as
        // Salesforce's rows arrive with attributes.type; canonicalizing the
        // label into the person/organization split is the mapper's concern.
        entity_type: 'object',
        name: 'name',
        email: 'email',
        phone: 'phone',
        address_line1: 'address.line1',
        address_city: 'address.city',
        address_state: 'address.state',
        address_zip: 'address.postal_code',
      },
      unmapped: {
        first_name:
          'Stripe stores one free-text name on a customer; splitting it into parts at the connector boundary is a guess, and the shared registry has a joinName transform but deliberately no splitter',
        last_name:
          'same single name field: the split would be inferred rather than read, and a wrong surname is worse than an absent one on a donor record',
        org_name:
          'a Stripe customer has no organization field distinct from name; a business customer puts the business in the same name string',
        notes_summary:
          'the nearest field is description, which Stripe documents as an arbitrary operator label rather than a note history, and no note object hangs off a customer',
        tags: 'Stripe carries arbitrary metadata key/value pairs, not tags; treating every metadata key as a tag would invent a taxonomy the organization never wrote',
        source_updated_at:
          'Stripe objects carry only created; a Customer records no last-modified timestamp, so there is no update watermark to read',
      },
    },
  },
});
