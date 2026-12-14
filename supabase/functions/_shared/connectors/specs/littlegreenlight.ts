/**
 * Little Green Light, as a connector spec.
 *
 * LGL is the only provider with a live connection row in production, so this is
 * the first retrofit that will ever be proven against a real org. The shipped
 * adapter already walked `limit`/`offset` pages privately, which is why it
 * graded FRAGILE rather than LOSSY: the loop was correct but it treated any
 * non-2xx after page one as the end of the list (a 429 on page three silently
 * returned two pages and reported success), and a 429 on page one failed the
 * whole sync. The paging declared here is what `fetchAll` walks instead, with
 * Retry-After honoured and the page ceiling reported as truncation.
 *
 * Endpoint paths are the adapter's REAL fetch calls, including the gifts search
 * filter and expand list it has always sent. `buildUrl` keeps a path's own
 * query and appends the paging params beside it; the URL serializer
 * percent-encodes `q[]` and the `|` in the filter, which decodes to the same
 * parameters LGL received before.
 *
 * Source paths were read off the live adapter (`LGLAdapter.processSyncData`)
 * and the live mapper (`mapLglGift`), not guessed from vendor docs. Where the
 * adapter genuinely carries no value, the field says so under `unmapped`, per
 * the completeness rule `defineConnector` enforces.
 */
import { defineConnector } from '../defineConnector.ts';

export const littlegreenlightSpec = defineConnector({
  slug: 'littlegreenlight',
  name: 'Little Green Light',
  vendor: 'Little Green Light',
  transport: 'rest_api_key',
  // Name only, and per organization: the token is pasted in Settings at
  // connect, encrypted, and stored in `connector_credentials.extra` (a table
  // no browser role can read), then resolved by `BaseAdapter.getCredentials`
  // and sent as `Authorization: Bearer`. It is NOT a platform secret, so
  // `connector:creds` reporting it "not set" is the doctor's blind spot, not a
  // missing configuration.
  credentials: ['LGL_API_KEY'],
  endpoints: {
    // LGL v1 pages every list with limit/offset and answers `{ items, ... }`.
    // A full page means there is probably another one; the runtime walks until
    // a short page.
    constituents: {
      path: 'constituents',
      page: { style: 'offset', param: 'offset', sizeParam: 'limit', size: 100 },
      itemsPath: 'items',
    },
    // The filter selects every gift with a non-negative amount and the expand
    // list pulls the donor's name and contact points onto the gift record,
    // which is where the adapter reads them for the donations row.
    gifts: {
      path: 'gifts/search?q[]=gift_amount=gte|0&expand=first_name,last_name,org_name,email_addresses,phone_numbers,street_addresses',
      page: { style: 'offset', param: 'offset', sizeParam: 'limit', size: 100 },
      itemsPath: 'items',
    },
    // Walked by syncPledgeSchedule, mapped by mapLglPledge. Not a canonical
    // entity here: the pledge model lives in finance/pledgeSync.ts.
    pledges: {
      path: 'pledges',
      page: { style: 'offset', param: 'offset', sizeParam: 'limit', size: 100 },
      itemsPath: 'items',
    },
  },
  entities: {
    constituent: {
      from: 'constituents',
      map: {
        // The adapter falls back to constituent_id when id is absent.
        external_id: 'id',
        // The presence of org_name is what decides the type: the adapter reads
        // `org_name && !first_name` to write 'organization' rather than
        // 'person'. Named here as the field that carries the fact, because it
        // is the one the adapter actually reads; LGL's own is_org boolean is a
        // vendor-doc claim this cell could not verify against a live response,
        // and asserting it here would be the kind of unchecked claim the
        // connector contract exists to stop. Decoding belongs in a mapper.
        entity_type: 'org_name',
        first_name: 'first_name',
        last_name: 'last_name',
        org_name: 'org_name',
        // First of the coalesce the adapter actually reads: email_address ??
        // email, then a synthesized lgl_noemail_<id> placeholder so the
        // nonprofit_id+email upsert key is never null.
        email: 'email_address',
        source_updated_at: 'updated_at',
      },
      unmapped: {
        name: 'LGL returns first_name, last_name and org_name separately; the display name is joined downstream',
        phone:
          'phone_numbers only arrive on a constituent when the request expands them, and the constituents walk the adapter sends does not; the gifts walk expands them onto the gift instead',
        address_line1:
          'street_addresses only arrive on a constituent when the request expands them, and the constituents walk the adapter sends does not',
        address_city:
          'street_addresses only arrive on a constituent when the request expands them, and the constituents walk the adapter sends does not',
        address_state:
          'street_addresses only arrive on a constituent when the request expands them, and the constituents walk the adapter sends does not',
        address_zip:
          'street_addresses only arrive on a constituent when the request expands them, and the constituents walk the adapter sends does not',
        notes_summary:
          'notes live on the per-constituent notes endpoint and would cost one extra request per record',
        tags: 'LGL groups and categories sit on separate per-constituent endpoints, not on the constituent list record',
      },
    },
    gift: {
      from: 'gifts',
      map: {
        // mapLglGift falls back to gift_id when id is absent.
        external_id: 'id',
        // First of the coalesce mapLglGift actually reads: received_amount ??
        // amount. A gift carrying only `amount` lands at zero on this path,
        // because a spec `map` reads one path and the registry has no coalesce
        // transform; that is the mapper's fallback, recorded rather than
        // claimed. Before T296 the transform below had no path, so it read
        // `amount`, which no LGL gift fixture in the tests carries.
        amount: 'received_amount',
        deductible_amount: 'deductible_amount',
        // The adapter preserves created_at = received_date until the 47 call
        // sites that read created_at as the gift date migrate to received_date;
        // both deliberately read the same source field.
        created_at: 'received_date',
        received_date: 'received_date',
        // First of each coalesce mapLglGift actually reads: fund_name ?? fund,
        // campaign_name ?? campaign, appeal_name ?? appeal. When the gift
        // carries gift_allocations, foldDesignations keeps the whole list.
        fund: 'fund_name',
        campaign: 'campaign_name',
        appeal: 'appeal_name',
        source_updated_at: 'updated_at',
        // The donor link, and the same field `mapLglGift` reads. An LGL gift
        // names its constituent by the id the constituents walk returns as
        // `id`, so the two sides join without translation.
        constituent_external_id: 'constituent_id',
      },
      transforms: {
        // LGL sends decimal dollars on both, which `mapLglGift` keeps through
        // `money()` (and `LGLAdapter` sums with parseFloat into total_given),
        // and dollars are the canonical unit (see `transforms.ts`).
        amount: 'parseAmount',
        deductible_amount: 'parseAmount',
      },
      unmapped: {
        currency: 'LGL sends no currency field on gifts; rows default to USD downstream',
        status:
          'the gifts search feed returns recorded gifts only, so the adapter records every row as completed',
        payment_method:
          "mapLglGift reads gift_type_name, which is LGL's gift category (Gift, Pledge Payment, In Kind) and lands in gift_type, not the tender; decoding LGL's payment type onto payment_method belongs in the mapper",
        deposited_amount:
          'no bank-deposit figure is read off the gift search record; deposits live in LGL deposit reports',
        recurring_series_id:
          'an LGL pledge is its own record walked by the pledges endpoint and mapped by mapLglPledge, not a series id carried on each gift',
      },
    },
  },
});
