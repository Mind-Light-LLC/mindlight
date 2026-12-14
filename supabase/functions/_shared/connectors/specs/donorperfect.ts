/**
 * DonorPerfect, as a connector spec.
 *
 * The shipped adapter issued exactly one `donor/search` and one `gift/search`
 * request each with no paging at all, so a large org synced whatever the first
 * response happened to carry and the screen looked fine. The paging declared
 * here is what `fetchAll` walks instead, and hitting the page ceiling is
 * reported as truncation rather than swallowed.
 *
 * ── What is vendor-verified and what is assumed (2026-09-01) ─────────────────
 *
 * Verified against SofterWare's published docs: DonorPerfect's public API is
 * the XML API at `donorperfect.net/prod/xmlrequest.asp`. It authenticates with
 * the key as a QUERY parameter (`apikey=`, no header auth exists), caps every
 * retrieval at 500 rows, and pages by ROW_NUMBER windows in dynamic SQL; it has
 * no page-number parameter.
 *
 * The adapter, our ground truth of what we call, addresses a JSON facade at
 * `api.donorperfect.net/v1/…/search` reading `results`, which appears in no
 * vendor doc. ASSUMED, therefore: the facade windows with `offset`/`limit`,
 * declared below as offset style at the vendor's documented 500-row ceiling.
 * Declaring style 'none' about a 500-row-capped source would recreate the exact
 * lie this runtime exists to end. The failure modes of the assumption are safe:
 * a facade that ignores the params and returns everything answers one short
 * page and the walk ends there (today's behavior, now with truncation visible),
 * and a pathological full-page echo stops at MAX_PAGES reporting truncated
 * rather than success, with duplicates collapsed by the upsert key.
 *
 * The credential is a NAME here, never a value; because the vendor's auth is
 * query-parameter-only, the adapter appends the key around the guarded fetch
 * (see `DonorPerfectAdapter.depsWithApiKey`) so it never appears in this spec
 * or in a path.
 *
 * Source paths were read off the live mapper (`mapDonorPerfectGift`) and the
 * adapter's donor projection, not guessed. Where the adapter genuinely carries
 * no value, the field says so under `unmapped`, per the completeness rule
 * `defineConnector` enforces.
 */
import { defineConnector } from '../defineConnector.ts';

export const donorperfectSpec = defineConnector({
  slug: 'donorperfect',
  name: 'DonorPerfect',
  vendor: 'SofterWare',
  transport: 'rest_api_key',
  // Name only. The per-org key itself lives encrypted on
  // `integration_connectors` and is resolved by `BaseAdapter.getCredentials`.
  credentials: ['DONORPERFECT_API_KEY'],
  endpoints: {
    // The `keyword=*` filter rides in the path (the adapter has always sent
    // it); `buildUrl` preserves a path's own query and appends the paging
    // params beside it. 500 is the vendor's documented retrieval ceiling.
    donors: {
      path: 'donor/search?keyword=*',
      page: { style: 'offset', param: 'offset', sizeParam: 'limit', size: 500 },
      itemsPath: 'results',
    },
    gifts: {
      path: 'gift/search?keyword=*',
      page: { style: 'offset', param: 'offset', sizeParam: 'limit', size: 500 },
      itemsPath: 'results',
    },
  },
  entities: {
    constituent: {
      from: 'donors',
      map: {
        external_id: 'donor_id',
        // DonorPerfect's donor_type code ('IN', 'CO', ...). The adapter
        // currently writes every contact as a person; decoding the code is the
        // mapper's job, but the type genuinely arrives on this field.
        entity_type: 'donor_type',
        first_name: 'first_name',
        last_name: 'last_name',
        email: 'email',
        phone: 'phone',
        address_line1: 'address',
        address_city: 'city',
        address_state: 'state',
        address_zip: 'zip',
        source_updated_at: 'last_modified',
      },
      unmapped: {
        name: 'donor/search returns first_name and last_name separately; the display name is joined downstream',
        org_name:
          'DonorPerfect flags organizations with org_rec and reuses last_name as the org name; no separate org-name field exists on the search record',
        notes_summary:
          'contact notes live in dpnotes, a separate DonorPerfect table the donor search does not return',
        tags: 'DonorPerfect flags and codes live in dpcodes lookups, not on the donor search record',
      },
    },
    gift: {
      from: 'gifts',
      map: {
        external_id: 'gift_id',
        // Where the gift's money lives; `transforms` below gives its unit.
        amount: 'amount',
        // The adapter preserves created_at = date until consumers migrate to
        // received_date; see the note in LGLAdapter.
        created_at: 'date',
        // mapDonorPerfectGift falls back to `date` when gift_date is absent.
        received_date: 'gift_date',
        campaign: 'campaign',
        appeal: 'appeal',
        // First of the coalesce the mapper actually reads:
        // gl_code ?? solicit_code ?? fund, depending on how the org configured
        // its fund dimension.
        fund: 'gl_code',
        // The donor link, and the same field `mapDonorPerfectGift` reads.
        // `donor_id` is also the constituent entity's external_id above, so
        // the two sides join without translation.
        constituent_external_id: 'donor_id',
      },
      transforms: {
        // DonorPerfect sends dollars, which `mapDonorPerfectGift` keeps through
        // `money()`, and dollars are the canonical unit (see `transforms.ts`).
        amount: 'parseAmount',
      },
      unmapped: {
        currency: 'DonorPerfect sends no currency field on gifts; rows default to USD downstream',
        status:
          'the gift search feed returns recorded gifts only, so the adapter records every row as completed',
        payment_method:
          "DonorPerfect's gift_type code (CK, CA, VS, ...) is the payment method, but the mapper currently lands it undecoded in the row's gift_type column; decoding it belongs in mapDonorPerfectGift",
        deductible_amount:
          'DonorPerfect tracks fair-market value (fmv) rather than a deductible figure; deriving amount minus fmv belongs in a mapper',
        deposited_amount:
          'no bank-deposit figure exists on the gift search record; deposits live in DonorPerfect batch reports',
        source_updated_at:
          'the gift search record carries no last-modified stamp; freshness rides on the donor feed',
        recurring_series_id:
          'a DonorPerfect pledge is its own record linked by plink, not a series id carried on each gift',
      },
    },
  },
});
