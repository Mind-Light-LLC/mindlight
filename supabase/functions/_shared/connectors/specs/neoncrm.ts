/**
 * Neon CRM, as a connector spec.
 *
 * The shipped adapter walked `currentPage`/`pageSize` privately, which is why it
 * graded FRAGILE rather than LOSSY: the loop was correct, but it treated any
 * non-2xx after the first page as the end of the list, so a rate limit on page
 * three returned two pages and reported success, and a 429 on page one failed
 * the whole sync. It also capped itself at 500 pages with no way to say that it
 * had. The paging declared here is what `fetchAll` walks instead, with
 * Retry-After honoured and the page ceiling reported as truncation.
 *
 * Endpoint paths are the adapter's REAL fetch calls: `/v2/accounts` and
 * `/v2/donations`, both unfiltered, both with the org's Basic credential in a
 * header. Source paths were read off the live mappers (`reshapeNeonListAccount`,
 * `mapNeonAccount`, `mapNeonDonation`), not guessed from vendor docs. Where the
 * adapter genuinely carries no value, the field says so under `unmapped`, per
 * the completeness rule `defineConnector` enforces.
 *
 * ── Two things a reader should know before trusting this file ────────────────
 *
 * 1. The constituent paths are the LIST record's flat fields, not the nested
 *    account-detail shape `mapNeonAccount` consumes. `reshapeNeonListAccount`
 *    sits between them and reshapes `{ accountId, firstName, lastName,
 *    companyName, email }` into the nested form, deliberately, so a first sync
 *    does not issue one detail request per account. Everything that only exists
 *    on the detail record is therefore genuinely absent here, and says so.
 *
 * 2. Neon numbers pages from ZERO. The shared runtime's `page` style numbers
 *    from one (`pageParams` sends `state.index + 1`), which is right for the
 *    majority of vendors and wrong for this one. `neonPageStart()` below is the
 *    accommodation, and the reason it lives here rather than in the runtime is
 *    stated on it.
 */
import { defineConnector } from '../defineConnector.ts';
import type { PageState } from '../runtime/paging.ts';

/**
 * The walk state that makes the runtime's first request ask for Neon's FIRST
 * page rather than its second.
 *
 * `pageParams` emits `state.index + 1` for `style: 'page'`, because vendors
 * number from one far more often than from zero. Neon v2 numbers from zero: the
 * retired loop opened at `currentPage=0`, and starting at 1 would skip the first
 * `pageSize` accounts of every sync while reporting a clean success. That is
 * exactly the class of silent loss this runtime exists to end, so the walk is
 * seeded one index behind and the first request carries `currentPage=0`.
 *
 * This is the smallest correct accommodation available inside a connector cell.
 * The durable fix is a zero-based flag on `PageSpec` so the offset is declared
 * rather than seeded, and that is a reviewed runtime cell (CONNECTOR_PROGRAM.md
 * K5), not something to smuggle in beside a provider retrofit.
 *
 * A function rather than a constant so two concurrent walks cannot share one
 * state object.
 */
export function neonPageStart(): PageState {
  return { index: -1, taken: 0 };
}

export const neoncrmSpec = defineConnector({
  slug: 'neoncrm',
  name: 'Neon CRM',
  vendor: 'Neon One',
  transport: 'rest_api_key',
  // Names only. Neon authenticates with HTTP Basic where the username is the
  // org id and the password is the API key; both halves live encrypted on
  // `integration_connectors` and are resolved by `BaseAdapter.getCredentials`.
  // The org id is listed because it is half of a credential, not a setting: the
  // pair fails to authenticate without it.
  credentials: ['NEON_ORG_ID', 'NEON_API_KEY'],
  endpoints: {
    // Neon v2 answers `{ accounts: [...], pagination: { totalPages } }` with a
    // zero-indexed `currentPage`. The walk ends on a short page; `totalPages` is
    // not consulted, which costs one extra request when the record count is an
    // exact multiple of the page size and needs no vendor-specific code.
    accounts: {
      path: 'accounts',
      page: { style: 'page', param: 'currentPage', sizeParam: 'pageSize', size: 200 },
      itemsPath: 'accounts',
    },
    // Same envelope, keyed by resource.
    donations: {
      path: 'donations',
      page: { style: 'page', param: 'currentPage', sizeParam: 'pageSize', size: 200 },
      itemsPath: 'donations',
    },
  },
  entities: {
    constituent: {
      from: 'accounts',
      map: {
        // reshapeNeonListAccount reads accountId and falls back to id.
        external_id: 'accountId',
        // The presence of companyName with no personal name is what decides the
        // type: `reshapeNeonListAccount` reads `companyName && !firstName &&
        // !lastName` to build a company account, and `mapNeonAccount` then reads
        // the company name to write 'organization' rather than 'person'. Named
        // here as the field that carries the fact, because it is the one the
        // adapter actually reads. Decoding belongs in a mapper.
        entity_type: 'companyName',
        first_name: 'firstName',
        last_name: 'lastName',
        org_name: 'companyName',
        // One email field on the list record. The mapper routes it to the
        // individual's email1 or the company's depending on the account type;
        // the source is the same field either way.
        email: 'email',
      },
      unmapped: {
        name: 'the Neon list record carries firstName, lastName and companyName separately and no joined display name; the join happens downstream',
        phone:
          'mapNeonAccount reads phone1 off the primary contact, which only exists on the account DETAIL record; the list walk the adapter sends does not fetch details, deliberately, to avoid one request per account on a first sync',
        address_line1:
          'mapNeonAccount reads no street line at all, on either shape; only city, state and postal code are projected',
        address_city:
          'addresses arrive on the primary contact of the account DETAIL record, which the list walk does not fetch; a later incremental pass backfills them',
        address_state:
          'addresses arrive on the primary contact of the account DETAIL record, which the list walk does not fetch; a later incremental pass backfills them',
        address_zip:
          'addresses arrive on the primary contact of the account DETAIL record, which the list walk does not fetch; a later incremental pass backfills them',
        notes_summary:
          'Neon notes sit on a per-account endpoint and would cost one extra request per record',
        tags: 'Neon holds groups and custom fields on separate endpoints, not on the account list record',
        source_updated_at:
          'the account list record carries no last-modified stamp that mapNeonAccount reads, so incremental sync falls back to a full walk',
      },
    },
    gift: {
      from: 'donations',
      map: {
        external_id: 'id',
        // Where the donation's money lives; `transforms` below gives its unit.
        amount: 'amount',
        // The adapter preserves created_at = date until the call sites that read
        // created_at as the gift date migrate to received_date; both deliberately
        // read the same source field.
        created_at: 'date',
        received_date: 'date',
        status: 'status',
        campaign: 'campaign.name',
        fund: 'fund.name',
        // The donor link, and the same field `mapNeonDonation` reads.
        // `accountId` is also the constituent entity's external_id above, so
        // the two sides join without translation.
        constituent_external_id: 'accountId',
      },
      transforms: {
        // Neon sends decimal dollars on the donation record, which
        // `mapNeonDonation` keeps through `money()`, and dollars are the
        // canonical unit (see `transforms.ts`).
        amount: 'parseAmount',
      },
      unmapped: {
        currency: 'Neon sends no currency field on donations; rows default to USD downstream',
        appeal:
          'mapNeonDonation reads campaign and fund only; Neon models an appeal as a separate object the donation list record does not carry',
        payment_method:
          "Neon's tender arrives as a nested payment object the donation list record does not expand, and decoding it onto payment_method belongs in a mapper",
        deductible_amount:
          'no deductible figure is read off the donation record; Neon reports it per-donation only when the org configures it',
        deposited_amount:
          'no bank-deposit figure exists on the donation list record; deposits live in Neon reports',
        source_updated_at:
          'the donation list record carries no last-modified stamp that mapNeonDonation reads',
        recurring_series_id:
          'a Neon recurring donation is its own object on a separate endpoint rather than a series id carried on each donation',
      },
    },
  },
});
