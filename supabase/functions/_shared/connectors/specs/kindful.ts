/**
 * Kindful, as a connector spec.
 *
 * ── The paging question this cell was asked to settle first ──────────────────
 *
 * Kindful's shipped adapter DOES page, and it pages by page number: it walked
 * `page=1..500` with `per_page=100` and stopped on a short page. That is
 * one-based, which is what the runtime's `page` style already emits
 * (`pageParams` sends `state.index + 1`), so this spec declares the paging the
 * adapter has always sent rather than a style inferred from vendor docs. The
 * connect probe sends the same pair (`contacts?page=1&per_page=1`), which is
 * the second piece of evidence that one is the first page and not the second.
 *
 * What the adapter got wrong was everything around the loop. It treated ANY
 * non-2xx after the first page as the end of the list, so a rate limit on page
 * three returned two pages and reported success, and a 429 on page one failed
 * the whole sync. It also stopped at its own 500-page cap with no way to say
 * that it had. The paging declared here is what `fetchAll` walks instead, with
 * Retry-After honoured and the page ceiling reported as truncation.
 *
 * Source paths were read off the live mappers (`mapKindfulContact`,
 * `mapKindfulTransaction`), not guessed from vendor docs. Where the adapter
 * genuinely carries no value, the field says so under `unmapped`, per the
 * completeness rule `defineConnector` enforces.
 */
import { defineConnector } from '../defineConnector.ts';

export const kindfulSpec = defineConnector({
  slug: 'kindful',
  name: 'Kindful',
  vendor: 'Kindful',
  transport: 'rest_api_key',
  // Name only. The org's own application token lives encrypted on
  // `integration_connectors` and is resolved by `BaseAdapter.getCredentials`;
  // the adapter sends it as the Rails-style `Authorization: Token token="..."`,
  // which is the non-OAuth Customer API scheme, not a Bearer token.
  credentials: ['KINDFUL_API_KEY'],
  endpoints: {
    // Kindful v1 answers `{ contacts: [...] }` and pages with page/per_page
    // from page one. A full page means there is probably another one; the walk
    // ends on a short page.
    contacts: {
      path: 'contacts',
      page: { style: 'page', param: 'page', sizeParam: 'per_page', size: 100 },
      itemsPath: 'contacts',
    },
    // Same envelope, keyed by resource.
    transactions: {
      path: 'transactions',
      page: { style: 'page', param: 'page', sizeParam: 'per_page', size: 100 },
      itemsPath: 'transactions',
    },
  },
  entities: {
    constituent: {
      from: 'contacts',
      map: {
        external_id: 'id',
        // `type` is what mapKindfulContact actually reads to decide the kind:
        // it compares the lowercased value against 'organization' and only
        // falls back to inferring from the name fields when that does not
        // match. Named here as the field that carries the fact; decoding it
        // belongs in the mapper.
        entity_type: 'type',
        first_name: 'first_name',
        last_name: 'last_name',
        // First of the coalesce mapKindfulContact actually reads: company_name
        // then name. The mapper keeps it only for a contact whose type says
        // organization, so a person's employer never lands in org_name.
        org_name: 'company_name',
        email: 'email',
        phone: 'phone',
        address_city: 'address.city',
        address_state: 'address.state',
        address_zip: 'address.postal_code',
        source_updated_at: 'updated_at',
      },
      unmapped: {
        name: "Kindful sends a `name` field, but mapKindfulContact reads it only as a fallback org name for an organization contact and never writes the canonical display name; a person's name is joined downstream from first_name and last_name",
        address_line1:
          'mapKindfulContact reads city, state and postal code off the address object and no street line at all; adding one would be a claim about a field this cell could not verify against a live response',
        notes_summary:
          'Kindful notes sit on a per-contact endpoint and would cost one extra request per record',
        tags: 'Kindful groups and campaigns sit on separate endpoints, not on the contact list record',
      },
    },
    gift: {
      from: 'transactions',
      map: {
        external_id: 'id',
        // Kindful is the one CRM in this wave that reports integer minor units.
        // The path reads them; `transforms` below converts them to the
        // canonical dollars. This used to be a bare path on the claim that
        // cents WERE the canonical unit, which would have written every
        // spec-driven gift a hundred times larger than `mapKindfulTransaction`
        // does, since that mapper divides by 100 through `cents()`.
        amount: 'amount_in_cents',
        // The adapter preserves created_at = created_at until the call sites
        // that read created_at as the gift date migrate to received_date; both
        // deliberately read the same source field, which for Kindful is the
        // transaction's own creation stamp.
        created_at: 'created_at',
        received_date: 'created_at',
        // First of each coalesce mapKindfulTransaction actually reads:
        // campaign.name then campaign_name, fund.name then fund_name.
        campaign: 'campaign.name',
        fund: 'fund.name',
        // The donor link, and the same field `mapKindfulTransaction` reads.
        // A Kindful transaction names its contact by the id the contacts
        // walk returns as `id`, so the two sides join without translation.
        constituent_external_id: 'contact_id',
      },
      transforms: {
        amount: 'minorUnitsToMajor',
      },
      unmapped: {
        currency: 'Kindful sends no currency field on transactions; rows default to USD downstream',
        status:
          'the transactions feed returns money already received, so the adapter records every row as completed rather than reading a status field off the record',
        appeal:
          'mapKindfulTransaction reads campaign and fund only; Kindful has no appeal object on the transaction list record',
        payment_method:
          'Kindful reports the tender on a nested payment object the transaction list record does not expand, and decoding it onto payment_method belongs in a mapper',
        deductible_amount:
          'no deductible figure is read off the transaction record; Kindful reports non-deductible amounts separately when an org configures them',
        deposited_amount:
          'no bank-deposit figure exists on the transaction list record; deposits live in Kindful reports',
        source_updated_at:
          'mapKindfulTransaction reads no last-modified stamp off the transaction; freshness rides on the contact feed, which does carry updated_at',
        recurring_series_id:
          'a Kindful recurring gift is its own object on a separate endpoint rather than a series id carried on each transaction',
      },
    },
  },
});
