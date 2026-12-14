/**
 * Blackbaud Financial Edge NXT (SKY "General Ledger" API), as a connector spec.
 *
 * The sibling of `specs/blackbaud.ts`, and the last of the C1 retrofits.
 * Blackbaud sells Raiser's Edge NXT and Financial Edge NXT as separate products
 * behind ONE developer app and ONE `Bb-Api-Subscription-Key`, so this spec
 * carries the same credential names and the same paging idiom, and differs only
 * in its endpoints and in what its records are.
 *
 * ── What the shipped code did, and what this replaces ────────────────────────
 *
 * `FinancialEdgeAdapter` was the LAST caller of `BlackbaudSkyAdapter.skyFetchAll`,
 * the private `limit`/`offset` loop C1.4 deliberately left in place naming this
 * cell as its removal condition. With these three reads on the runtime it has no
 * callers left, so it is deleted here.
 *
 * That loop was better than most of the fourteen (it did page, and it reported a
 * late failure through `onPartial`, which this caller actually passed), and it
 * was still wrong in the way this program exists to end: nothing in it mentioned
 * 429 or `Retry-After`, so a rate limit on page one threw and a rate limit on
 * page three ended the walk quietly with a partial ledger. A partial LEDGER is
 * worse than a partial donor list, because the numbers still balance. They are
 * just not the organization's numbers.
 *
 * ── Where these paths and numbers come from ──────────────────────────────────
 *
 * The adapter's REAL fetch calls in `runSync`, not vendor documentation:
 *
 *   skyFetchOne(`${GL}/accounts/structure`)
 *   skyFetchAll(`${GL}/accounts/codes`,           { limit: 1000 })
 *   skyFetchAll(`${GL}/accounts`,                 { limit: 5000, query: { last_modified } })
 *   skyFetchAll(`${GL}/transactiondistributions`, { limit: 5000, query: { last_modified, post_status: 'Posted' } })
 *
 * where `GL` is `/generalledger/v1`. The envelope is `{ count, value: [...] }`,
 * which is why `itemsPath` is `value` on the three list endpoints.
 *
 * `last_modified` is declared as `since` rather than baked into a path, because
 * it is what makes `incrementalSync` a genuine server-side filter instead of a
 * full pull thrown away client-side. `post_status=Posted` stays IN the path: it
 * is not a cursor and not a window, it is part of which endpoint this is. An
 * unposted distribution is a draft that has not reached the ledger.
 *
 * ── The one number that changes, and why that is an improvement ──────────────
 *
 * `limit` moves from 1000 and 5000 to 500, which is `MAX_PAGE_SIZE`, the size
 * every other spec is declared at and the size `fetchAll` sends whatever a spec
 * asks for. Declared rather than capped down silently, exactly as
 * `specs/blackbaud.ts` argues for the same number.
 *
 * The ceiling does not shrink with it. The retired loop stopped at 200 pages of
 * 5000; the runtime stops at `MAX_PAGES` (2,000) pages of 500. Both top out
 * around a million records, and the difference is that reaching it is now
 * reported as `truncated` on the sync run rather than announced by an
 * `onPartial` callback from inside a loop.
 *
 * ── Why /accounts/structure is declared but not walked ───────────────────────
 *
 * It is a real read the sync depends on (it says which slice of an account
 * number is the fund, which the account code, which the department; get it wrong
 * and every account is mis-bucketed), so leaving it out would make this file an
 * incomplete account of what the connector fetches. It is declared `style:
 * 'none'`, which is the TRUE claim here: the endpoint takes no `limit` and no
 * `offset`, per `skyFetchOne`'s own note that sending pagination at an endpoint
 * that does not declare it earns an intermittent 400 on strict tenants.
 *
 * It is still executed by `skyFetchOne` rather than by `fetchAll`, and that is
 * deliberate rather than unfinished: this endpoint answers a BARE ARRAY on some
 * tenants and a `{ value }` envelope on others, and `itemsPath` can name one
 * shape or the other, never both. `skyFetchOne` accepts either. Routing it
 * through the runtime to satisfy a tidiness rule would turn a shape difference
 * into an empty segment list, and the adapter reads an empty segment list as "no
 * account structure", which downgrades every account to a name heuristic while
 * reporting success.
 */
import { defineConnector } from '../defineConnector.ts';

/**
 * Every SKY list endpoint pages the same way: `limit` plus `offset`, answering
 * `{ count, value }`. There is no cursor and no next-page link, so the walk ends
 * on a short page, which is what `nextPage` does for `offset` style.
 *
 * 500 is `MAX_PAGE_SIZE`, so it is what the runtime will send whatever is
 * declared. See the header for why that is a smaller request and not a smaller
 * result.
 */
const SKY_PAGE = { style: 'offset', param: 'offset', sizeParam: 'limit', size: 500 } as const;

export const financialedgeSpec = defineConnector({
  slug: 'financialedge',
  name: 'Blackbaud Financial Edge NXT',
  vendor: 'Blackbaud',
  transport: 'rest_oauth',
  // Names only, never values, and the same application as Raiser's Edge: one
  // Blackbaud OAuth app, one platform subscription key. The per-org access and
  // refresh tokens live encrypted on `connector_credentials`, which no browser
  // role can read.
  //
  // The redirect URI is the ONE credential that differs from `specs/blackbaud.ts`,
  // and it is not cosmetic. `ProviderOAuthCallback` is told which provider it is
  // by its ROUTE, and the signed state carries no provider field, so two SKY
  // connectors sharing one callback path could not be told apart and a Financial
  // Edge authorization would be persisted onto the Raiser's Edge connector row.
  // The path comes from oauthCallbackUri('financialedge'), not from this env name.
  credentials: [
    'BLACKBAUD_CLIENT_ID',
    'BLACKBAUD_CLIENT_SECRET',
    'BLACKBAUD_SUBSCRIPTION_KEY',
    'FINANCIAL_EDGE_REDIRECT_URI',
  ],
  // No `baseUrl` and no `auth`: `SpecDrivenAdapter` refuses such a spec and
  // `AdapterFactory` keeps dispatching this slug to `FinancialEdgeAdapter`,
  // which is correct. The SKY host is one constant for every tenant but is
  // supplied by the adapter at fetch time, exactly as Raiser's Edge and HubSpot
  // do, so the runtime never carries a host.
  endpoints: {
    // Read FIRST on every run, and the order is not incidental: the structure
    // says which characters of an account number are the account code, the codes
    // say what category that code carries, and only then can an account be
    // sorted into revenue or expense. See the header for why this one is served
    // by `skyFetchOne` rather than by the runtime.
    account_structure: {
      path: 'generalledger/v1/accounts/structure',
      page: { style: 'none' },
    },
    // The account-code dictionary: value, category (Asset / Revenue / Expense),
    // net-asset class. This is what makes Financial Edge not have to guess the
    // things the QuickBooks path guesses.
    account_codes: {
      path: 'generalledger/v1/accounts/codes',
      page: SKY_PAGE,
      itemsPath: 'value',
    },
    // The chart of accounts. `last_modified` is a genuine server-side filter, so
    // an incremental run asks for the window rather than pulling everything and
    // discarding most of it.
    accounts: {
      path: 'generalledger/v1/accounts',
      page: SKY_PAGE,
      itemsPath: 'value',
      since: 'last_modified',
    },
    // The ledger lines. `post_status=Posted` is part of the endpoint's identity
    // rather than a window: an unposted distribution is a draft entry that has
    // not hit the ledger, and importing one would report money the books do not
    // yet show.
    transaction_distributions: {
      path: 'generalledger/v1/transactiondistributions?post_status=Posted',
      page: SKY_PAGE,
      itemsPath: 'value',
      since: 'last_modified',
    },
  },
  entities: {},
  // Financial Edge is a FUND ACCOUNTING SYSTEM. What these endpoints return is a
  // chart of accounts and general-ledger transaction distributions, which this
  // product writes to `chart_of_accounts` and `financial_transactions`, and to
  // no canonical table.
  //
  // `CANONICAL_SCHEMA_SPEC` is fundraising, delivery and grants shaped
  // (constituent, gift, client, service episode, grant application) and carries
  // NO ledger object, so every entity key `defineConnector` accepts would be a
  // false statement about these records. `gift` is the nearest and the worst: a
  // distribution is one SIDE of one line of a posted transaction, so filing them
  // as gifts would count both halves of every entry, book payroll and rent as
  // fundraising, and double-count a single donation split across two projects,
  // which is the exact split `mapFinancialEdgeDistribution` exists to keep
  // separate.
  //
  // Same finding as Plaid (C1.7) and QuickBooks (C1.8), reached from a third
  // side: Plaid is the bank's view of the ledger, QuickBooks the bookkeeper's,
  // this the fund accountant's. Whether the canonical model should grow a ledger
  // entity is filed separately and is not decided here.
  noCanonicalEntities:
    'Financial Edge returns a chart of accounts and general-ledger transaction distributions ' +
    '(one side of one line of a posted entry, carrying rent, payroll and transfers alongside ' +
    'revenue) which this product writes to chart_of_accounts and financial_transactions; the ' +
    'canonical model carries no ledger object, and the nearest entity, gift, would count both ' +
    'halves of every entry and file payroll as fundraising',
  // No writeOperations: `PROVIDER_DEFINITIONS.financialedge` declares none and
  // the adapter implements no `writeRecord`, so this connector is read-only and
  // says so.
  //
  // No `freshness` either: the probe names an entity and this connector declares
  // none. Staleness for the ledger is `integration_connectors.cursor.last_modified`,
  // which the adapter already stamps, and only on a run that wrote everything it
  // read.
});
