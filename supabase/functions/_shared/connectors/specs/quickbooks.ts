/**
 * QuickBooks Online, as a connector spec.
 *
 * ── What the shipped code did, and what this replaces ────────────────────────
 *
 * `QuickBooksAdapter.fullSync` issued six one-shot queries and stopped:
 *
 *   SELECT * FROM Account MAXRESULTS 1000
 *   SELECT * FROM Purchase     ORDERBY TxnDate DESC MAXRESULTS 500
 *   SELECT * FROM Bill         ORDERBY TxnDate DESC MAXRESULTS 500
 *   SELECT * FROM Invoice      ORDERBY TxnDate DESC MAXRESULTS 500
 *   SELECT * FROM Deposit      ORDERBY TxnDate DESC MAXRESULTS 500
 *   SELECT * FROM JournalEntry ORDERBY TxnDate DESC MAXRESULTS 500
 *
 * There is no `STARTPOSITION` anywhere in that file and no loop around the
 * request, so an organization with more than 500 purchases synced its 500 most
 * recent ones and reported success. That is the exact shape of the failure this
 * program exists to end: a short list and a complete list look identical on
 * screen. Nothing in it mentioned 429, `Retry-After` or backoff either, so a
 * rate limit failed the whole sync.
 *
 * The paging declared here is what `adapters/quickbooks/queryWalk.ts` walks
 * instead, with Intuit's own `Retry-After` honoured and the page ceiling
 * reported as `truncated` on the sync run.
 *
 * ── Why the shared runtime does not execute this spec ────────────────────────
 *
 * `fetchAll` builds a GET and puts a `PageSpec`'s parameters on the URL as
 * QUERY PARAMETERS. QuickBooks' paging is not carried in query parameters. It
 * is carried inside the value of the one query parameter there is: the request
 * is `/v3/company/{realmId}/query?query=<text>` and the paging is two clauses
 * of that text, `STARTPOSITION` and `MAXRESULTS`. Appending `&STARTPOSITION=501`
 * to the URL would not be a smaller page of results, it would be a parameter
 * Intuit ignores, so every request would return page one, `nextPage` would see a
 * full page every time, and the walk would spin to the 2,000-page ceiling
 * duplicating the same 500 records. A truncation bug traded for a hammering bug.
 *
 * This is the same CLASS of gap Plaid records (`specs/plaid.ts`): the cursor is
 * somewhere `EndpointSpec` cannot address. So QuickBooks owns its transport the
 * way Plaid and Stripe do, and this file is a description a reviewer can hold
 * that walker against rather than a second implementation of it.
 * `connector-quickbooks-spec.test.ts` pins the two together, including that the
 * walker's first request is byte-for-byte the URL these endpoint paths declare.
 *
 * The alternative was `style: 'none'`, and that is the one thing this file must
 * not say. `none` is a CLAIM that an endpoint returns everything in one
 * response, and the reason QuickBooks was FRAGILE is that the shipped code made
 * that claim implicitly and it was false.
 *
 * ── Where these paths and numbers come from ──────────────────────────────────
 *
 * The six SELECT statements are the adapter's REAL fetch calls, copied off
 * `fullSync`, which is why `QB_QUERIES` below is exported and consumed by both
 * the walker and the endpoint paths: there is no second copy to drift.
 *
 * `itemsPath` is `QueryResponse.<Entity>` because that is where the rows the
 * adapter reads actually live (`accountResp?.QueryResponse?.Account`,
 * `results[0]?.QueryResponse?.Purchase`, and so on). A query that matches
 * nothing answers a `QueryResponse` with no entity key at all, which
 * `extractItems` reads as an empty page and ends the walk on.
 *
 * `Payment` is deliberately absent, matching the adapter and its comment: a
 * customer Payment settles an Invoice already recorded as income, so ingesting
 * both double-counts revenue. `PROVIDER_DEFINITIONS.quickbooks.sourceObjects`
 * lists Payment; that list is what the connector may see, not what it reads.
 *
 * ── Two honest notes about STARTPOSITION ─────────────────────────────────────
 *
 * 1. `STARTPOSITION` is ONE-BASED (the position of the first row to return),
 *    while the runtime's `offset` style emits `state.taken`, which is
 *    zero-based. That number is the only thing in this file that could not be
 *    read off the shipped adapter, because the shipped adapter never paged. So
 *    the walker sends NO `STARTPOSITION` at all on the first request, which
 *    makes page one byte-identical to the request this connector has always
 *    made against live company files, and sends `taken + 1` from page two on.
 *    The zero-based-versus-one-based mismatch is declared here rather than
 *    papered over; making `PageSpec` able to say it is a runtime cell.
 *
 * 2. `MAXRESULTS` moves from 1000 to 500 for accounts. 500 is `MAX_PAGE_SIZE`,
 *    the ceiling every other spec is declared at, and the change is strictly an
 *    improvement: the old request asked for 1000 rows ONCE and kept whatever
 *    came back, so a chart of accounts larger than 1000 was silently cut. The
 *    new one asks for 500 rows as many times as the ledger needs.
 */
import { defineConnector } from '../defineConnector.ts';

/** Rows per page. `MAX_PAGE_SIZE` in `runtime/paging.ts`, and Intuit's own cap. */
export const QB_PAGE_SIZE = 500;

/**
 * The SELECT text for each endpoint, WITHOUT the paging clauses.
 *
 * Exported because the walker builds page two onward from these and the
 * endpoint paths below build page one from them, so a change to a query is one
 * edit rather than two that can disagree. The ORDERBY is carried verbatim from
 * `fullSync`: it is load-bearing for a truncated walk, because a walk that stops
 * at a ceiling should have kept the most recent transactions rather than an
 * arbitrary window.
 */
export const QB_QUERIES = Object.freeze({
  accounts: 'SELECT * FROM Account',
  purchases: 'SELECT * FROM Purchase ORDERBY TxnDate DESC',
  bills: 'SELECT * FROM Bill ORDERBY TxnDate DESC',
  invoices: 'SELECT * FROM Invoice ORDERBY TxnDate DESC',
  deposits: 'SELECT * FROM Deposit ORDERBY TxnDate DESC',
  journal_entries: 'SELECT * FROM JournalEntry ORDERBY TxnDate DESC',
});

export type QuickBooksEndpoint = keyof typeof QB_QUERIES;

/**
 * The first page's request path for one endpoint: the query with `MAXRESULTS`
 * and no `STARTPOSITION`, which is what the shipped adapter has always sent.
 */
export function qbQueryPath(endpoint: QuickBooksEndpoint): string {
  return `query?query=${encodeURIComponent(`${QB_QUERIES[endpoint]} MAXRESULTS ${QB_PAGE_SIZE}`)}`;
}

/**
 * Every QuickBooks list read pages the same way, because they are all the same
 * endpoint with different SELECT text. `param` and `sizeParam` name the two
 * QUERY-LANGUAGE clauses rather than URL parameters; see the header.
 */
const QB_PAGE = {
  style: 'offset',
  param: 'STARTPOSITION',
  sizeParam: 'MAXRESULTS',
  size: QB_PAGE_SIZE,
} as const;

/** One endpoint declaration, so the six cannot drift apart from each other. */
function endpoint(key: QuickBooksEndpoint, entity: string) {
  return { path: qbQueryPath(key), page: QB_PAGE, itemsPath: `QueryResponse.${entity}` };
}

export const quickbooksSpec = defineConnector({
  slug: 'quickbooks',
  name: 'QuickBooks',
  vendor: 'Intuit',
  transport: 'rest_oauth',
  // Names only, never values. The OAuth app credentials live in edge secrets;
  // the per-org access and refresh tokens live encrypted on
  // `connector_credentials`, which no browser role can read.
  //
  // QUICKBOOKS_ENV is NOT listed, and the omission is deliberate: it selects
  // between Intuit's sandbox and production hosts and has a working default, so
  // listing it would make `connector:creds` report this connector as blocked
  // over a value it does not need. It is still a footgun (the adapter reads
  // both QUICKBOOKS_ENV and QUICKBOOKS_ENVIRONMENT because the prod secret was
  // set under the second spelling while the code read only the first), which is
  // a configuration bug, not a missing credential.
  credentials: ['QUICKBOOKS_CLIENT_ID', 'QUICKBOOKS_CLIENT_SECRET', 'QUICKBOOKS_REDIRECT_URI'],
  // No `baseUrl` and no `auth`, so `SpecDrivenAdapter` refuses this spec and
  // `AdapterFactory` keeps dispatching the slug to `QuickBooksAdapter`. That
  // refusal is correct and must stay, and there is no single base URL to declare
  // in any case: the host differs by Intuit environment
  // (`sandbox-quickbooks.api.intuit.com` versus `quickbooks.api.intuit.com`) and
  // every path is scoped to the org's own `realmId`, which is a per-connector
  // value on `integration_connectors.account_metadata`.
  endpoints: {
    // The Chart of Accounts. Synced FIRST on every run, because the account
    // classification map it produces is what tags the transaction rows in the
    // same run; a transaction walked before its accounts would fall back to the
    // name heuristic.
    accounts: endpoint('accounts', 'Account'),
    // The five transaction documents, each written to `financial_transactions`.
    // Purchases and Bills are expanded one row PER LINE when the lines reconcile
    // to the document total (`mappers/expenseLines.ts`), which is why a page of
    // 500 purchases can produce more than 500 rows.
    purchases: endpoint('purchases', 'Purchase'),
    bills: endpoint('bills', 'Bill'),
    invoices: endpoint('invoices', 'Invoice'),
    deposits: endpoint('deposits', 'Deposit'),
    journal_entries: endpoint('journal_entries', 'JournalEntry'),
  },
  entities: {},
  // QuickBooks is an ACCOUNTING SYSTEM. What these six endpoints return is a
  // chart of accounts and general-ledger documents: bills, vendor purchases,
  // customer invoices, bank deposits and journal entries. This product writes
  // them to `chart_of_accounts` and `financial_transactions`, and to no
  // canonical table.
  //
  // `CANONICAL_SCHEMA_SPEC` is fundraising, delivery and grants shaped
  // (constituent, gift, client, service episode, grant application). It carries
  // NO ledger object, so every entity key `defineConnector` accepts would be a
  // false statement about these records, and the loudest one is `gift`: a bank
  // deposit is not a donation. Filing one as a gift would put grant drawdowns,
  // transfers between the org's own accounts, payroll and vendor refunds into
  // the fundraising totals a board reads, and no reviewer downstream could see
  // where the number came from. Same finding as Plaid (C1.7) reached from the
  // other side: Plaid is the bank's view of the ledger, this is the
  // bookkeeper's.
  //
  // The C1.8 row in CONNECTOR_PROGRAM.md names "customers" beside accounts and
  // transactions, and a QuickBooks Customer would be a plausible `constituent`.
  // It is deliberately NOT declared here, because this cell is a RETROFIT: the
  // adapter issues no `SELECT * FROM Customer` anywhere, no mapper produces a
  // canonical constituent from a QuickBooks object, and
  // `PROVIDER_DEFINITIONS.quickbooks.sourceObjects` does not list Customer
  // either. Declaring an entity over an endpoint nothing fetches would be a
  // claim about columns that would arrive empty in production, which is the
  // failure C1.1 had to correct. Ingesting customers is a new read path with a
  // new mapper and a new row builder, which is its own cell.
  //
  // Whether the canonical model should grow a ledger entity is filed separately
  // and is not decided here.
  noCanonicalEntities:
    'QuickBooks returns a chart of accounts and general-ledger documents (vendor purchases, ' +
    'bills, customer invoices, bank deposits, journal entries) which this product writes to ' +
    'chart_of_accounts and financial_transactions; the canonical model carries no ledger ' +
    'object, and the nearest entity, gift, would file a bank deposit as a donation and put ' +
    'transfers, payroll and grant drawdowns into fundraising totals',
  // Mirrors `PROVIDER_DEFINITIONS.quickbooks.writeOperations`. The write-out
  // path (`writeRecord` to `adapters/quickbooks/billWrite.ts`) is governed in
  // `connectorWriteDispatch` and is untouched by this retrofit.
  writeOperations: ['create_bill'],
  // No `freshness`: the probe names an entity and this connector declares none.
  // Staleness for the ledger is `integration_connectors.cursor.last_updated`,
  // the Change Data Capture watermark the adapter already stamps.
});
