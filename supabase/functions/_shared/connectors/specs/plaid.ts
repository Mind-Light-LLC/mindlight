/**
 * Plaid, as a connector spec.
 *
 * ── What executes this, and why it is not `fetchAll` ─────────────────────────
 *
 * Plaid is the second connector after Stripe that OWNS ITS TRANSPORT, and the
 * reasons are different enough to be worth writing down rather than pointing at
 * Stripe's file. Stripe's exception is a solved problem we would have to
 * re-solve (the SDK owns auth, idempotency and the `stripeAccount` header).
 * Plaid's is that four separate properties of `/transactions/sync` are outside
 * what `EndpointSpec` and `PageSpec` can say at all:
 *
 *   1. The cursor rides in a POST JSON BODY. `pageParams` emits query
 *      parameters and `buildUrl` puts them on a URL; there is no body anywhere
 *      in the `rest_api_key` runtime.
 *   2. So do the credentials. `client_id`, `secret` and `access_token` are body
 *      fields, and `ConnectorAuth` describes only how a stored credential
 *      becomes a HEADER. A body style is not a missing enum case, it is a
 *      different custody question: the runtime would be assembling secrets into
 *      a payload rather than setting a header it was handed.
 *   3. One response carries THREE lists plus a deletion instruction: `added`,
 *      `modified`, `removed`. `itemsPath` names one array, and
 *      `FetchAllResult.records` has nowhere to put "these ids are void now".
 *   4. The cursor is a watermark ACROSS runs, not a position inside one walk.
 *      `fetchAll`'s checkpoint is a `PageState`; Plaid's `next_cursor` is stored
 *      on the connector row between syncs, which is what makes every Plaid sync
 *      incremental whatever the caller names it.
 *
 * Any one of those could arguably be a runtime seam. Together they describe a
 * different execution model, and the honest move was the same one C1.6 made for
 * Stripe: **the executor is `_shared/plaid/transactionsSyncWalk.ts`**, the
 * Plaid-shaped twin of `fetchAll`, which walks `has_more` / `next_cursor` and
 * reuses the runtime's PURE retry decisions (`decideRetry`, `parseRetryAfter`)
 * so the 429 policy is written once for every connector including this one.
 *
 * So this file is a description a reviewer can hold that walker against, not a
 * second implementation of it. `connector-plaid-spec.test.ts` pins the two
 * together.
 *
 * ── What the paging declaration does and does not claim ──────────────────────
 *
 * `style: 'cursor'`, `param: 'cursor'`, `cursorPath: 'next_cursor'` are all
 * literally true: that is the field Plaid reads the cursor from and the path it
 * answers with. What the declaration cannot express is that the parameter
 * travels in a body rather than a query string, and that the walk ends on
 * `has_more: false` rather than on an absent cursor. `morePath` is exactly the
 * field for the second half, and `defineConnector` rejects it outside a
 * `cursorFrom: 'last_item_id'` walk, correctly: the generic runtime does not
 * read it anywhere else, so declaring it here would name a termination
 * condition nothing honours.
 *
 * The alternative was `style: 'none'`, and that is the one thing this file must
 * not say. `/transactions/sync` is a paged endpoint; `none` is a CLAIM that an
 * endpoint returns everything in one response, and four shipped adapters
 * truncate every sync because that claim was made implicitly. A declaration
 * that is true but incomplete, with the gap written down, beats one that is
 * false and tidy.
 *
 * ── Why there is no baseUrl and no auth ──────────────────────────────────────
 *
 * `AdapterFactory` must keep dispatching Plaid to `PlaidAdapter`, and the
 * `SpecDrivenAdapter` fallback refuses any spec missing either field. That
 * refusal is correct here and must stay. There is also no single base URL to
 * declare: Plaid issues a DIFFERENT host and a different secret per environment
 * (`sandbox`, `development`, `production`), resolved from `PLAID_ENV` in
 * `../../plaid/config.ts`, so a `baseUrl` here would be wrong in two of three
 * deployments.
 *
 * ── Where the endpoints come from ────────────────────────────────────────────
 *
 * Read off the live adapter's real fetch calls, not vendor docs:
 * `PlaidAdapter.fullSync` for the sync walk, `fetchAndStoreAccounts` and
 * `findExistingItem` for `/accounts/get`. The non-list calls this connector
 * makes (`/link/token/create`, `/item/public_token/exchange`, `/item/remove`)
 * are deliberately absent: `EndpointSpec` describes a LIST endpoint, and a
 * one-shot exchange declared as one would be a paging claim about a call that
 * returns a single object.
 */
import { defineConnector } from '../defineConnector.ts';

export const plaidSpec = defineConnector({
  slug: 'plaid',
  name: 'Plaid',
  vendor: 'Plaid',
  // The org pastes nothing. Plaid Link hands back a public token which the
  // platform exchanges for a per-Item access token using ONE platform client id
  // and secret, so this is `rest_api_key` in the same sense Stripe Connect is:
  // the platform holds the key and the per-org handle scopes the read.
  transport: 'rest_api_key',
  // Names only, never values, and only the two `getPlaidConfig` refuses to run
  // without. `PLAID_ENV` and `PLAID_REDIRECT_URI` are configuration with real
  // defaults rather than credentials, so listing them here would make
  // `connector:creds` report a connector as blocked over a value it does not
  // need.
  credentials: ['PLAID_CLIENT_ID', 'PLAID_SECRET'],
  endpoints: {
    // The delta feed. `added` / `modified` / `removed` since the stored cursor,
    // walked by `../../plaid/transactionsSyncWalk.ts`. `itemsPath` names
    // `added` because that is the list a reader should compare the walker's
    // primary path against; `modified` and `removed` have NO expression in
    // `EndpointSpec`, which is one of the four reasons this connector is not
    // executed by the shared runtime.
    transactions_sync: {
      path: 'transactions/sync',
      page: { style: 'cursor', param: 'cursor', cursorPath: 'next_cursor', size: 500 },
      itemsPath: 'added',
    },
    // Every account behind one Item, in one unpaged response. `style: 'none'`
    // is a claim, and it is the true one here: Plaid returns the Item's whole
    // account list and offers no cursor, no offset and no page parameter.
    // Walked by `fetchAndStoreAccounts` after a link, and by `findExistingItem`
    // to decide whether a new link duplicates a bank the org already connected.
    accounts: {
      path: 'accounts/get',
      page: { style: 'none' },
      itemsPath: 'accounts',
    },
  },
  entities: {},
  // Plaid returns BANK LEDGER LINES: rent, payroll, a card charge, a deposit
  // whose payer it cannot name. `CANONICAL_SCHEMA_SPEC` is fundraising,
  // delivery and grants shaped and carries no ledger object, so this connector
  // writes `financial_transactions` and never a canonical table. The nearest
  // entity is `gift`, and it is the worst possible choice: a bank deposit is not
  // a donation, so filing one as a gift would put grant drawdowns, transfers
  // between the org's own accounts and payroll reimbursements into fundraising
  // totals that a board reads. Stated rather than guessed, per K3.
  noCanonicalEntities:
    'Plaid returns bank ledger lines (rent, payroll, card charges, deposits whose payer it ' +
    'cannot name) which this product writes to financial_transactions; the canonical model ' +
    'carries no ledger object, and the nearest entity, gift, would file a bank deposit as a ' +
    'donation and put transfers and payroll into fundraising totals',
  // Read-only. Plaid has no write surface in this product and
  // `PROVIDER_DEFINITIONS.plaid` correctly declares none.
  //
  // No `freshness` either: the probe names an entity, and this connector has
  // none. Staleness for the bank feed is `plaid_connections.transactions_last_synced_at`,
  // which the adapter already stamps.
});
