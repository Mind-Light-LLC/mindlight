/**
 * Blackbaud Raiser's Edge NXT (SKY API), as a connector spec.
 *
 * The second `rest_oauth` spec, and the one C0.2 was built for as much as
 * HubSpot was. Blackbaud rotates the refresh token on every exchange, so the
 * persist inside `withFreshAccessToken` is load-bearing rather than
 * housekeeping, and a walk that outlives its access token has to re-resolve
 * credentials mid-flight rather than fail.
 *
 * ── What the shipped code did, and what this replaces ────────────────────────
 *
 * `BlackbaudSkyAdapter.skyFetchAll` walked `limit`/`offset` in a private loop
 * capped at 200 pages. It was better than most of the fourteen (it did page, and
 * it reported a late failure through `onPartial`), and it was still wrong in the
 * two ways this program exists to end: nothing in it mentioned 429 or
 * `Retry-After`, so a rate limit on page one failed the whole sync and a rate
 * limit on page three ended the walk quietly with a partial list; and the
 * Raiser's Edge caller passed no `onPartial` at all, so both the ceiling and the
 * mid-walk stop were invisible to the sync run. The paging declared here is what
 * `fetchAll` walks instead, with the vendor's own Retry-After honoured and the
 * page ceiling reported as `truncated` on the run.
 *
 * ── Where these paths and numbers come from ──────────────────────────────────
 *
 * Endpoints are the adapter's REAL fetch calls: `BlackbaudAdapter.fullSync`
 * calls `skyFetchAll('/constituent/v1/constituents')` and
 * `skyFetchAll('/gift/v1/gifts')` with no options, so it takes that method's
 * default `limit` of 500 and its `offset` walk. Both are declared here at the
 * same size rather than at some size vendor documentation would prefer, because
 * the point of a retrofit is to describe the request the org's tenant has
 * actually been receiving.
 *
 * The envelope is `{ count, value: [...] }`, which is why `itemsPath` is
 * `value`. `skyFetchAll` also accepted a bare top-level array; that fallback
 * exists for the unpaged SKY reads (`/classes`, `/accounts/structure`) that
 * `skyFetchOne` serves, not for these two list endpoints, so it is deliberately
 * not carried into this spec.
 *
 * Source paths were read off the live mappers (`mapBlackbaudConstituent` and
 * `mapBlackbaudGift` in `adapters/mappers/crmMappers.ts`), never from Blackbaud's
 * documentation. C1.1 made that mistake and had to correct it: a field the
 * vendor documents but the mapper never reads is a claim about a column that
 * would arrive empty in production, and the completeness rule cannot catch it
 * because the field IS accounted for. Where the mapper carries no value, the
 * field says so under `unmapped` with the reason.
 *
 * The base URL (`https://api.sky.blackbaud.com`) is the same for every tenant
 * but is still supplied by the adapter at fetch time, exactly as HubSpot's is,
 * so the runtime never carries a host.
 */
import { defineConnector } from '../defineConnector.ts';

/**
 * Every SKY list endpoint pages the same way: `limit` plus `offset`, answering
 * `{ count, value }`. There is no cursor and no next-page link, so the walk ends
 * on a short page, which is what `nextPage` does for `offset` style.
 *
 * 500 is the size the shipped Raiser's Edge sync has always requested (the
 * default in `skyFetchAll`), and it is also the runtime's `MAX_PAGE_SIZE`, so it
 * is declared rather than capped down silently.
 */
const SKY_PAGE = { style: 'offset', param: 'offset', sizeParam: 'limit', size: 500 } as const;

export const blackbaudSpec = defineConnector({
  slug: 'blackbaud',
  name: "Blackbaud Raiser's Edge NXT",
  vendor: 'Blackbaud',
  transport: 'rest_oauth',
  // Names only, never values. The OAuth app credentials and the platform
  // subscription key live in edge secrets; the per-org access and refresh tokens
  // live encrypted on `connector_credentials`, which no browser role can read.
  //
  // BLACKBAUD_SUBSCRIPTION_KEY is listed beside the OAuth three because a SKY
  // request needs BOTH: a bearer token the org granted AND the platform
  // `Bb-Api-Subscription-Key` header that identifies our application. A tenant
  // that authorizes successfully and then 401s on every read is what a missing
  // subscription key looks like, so it belongs in the one place
  // `connector:creds` reads.
  credentials: [
    'BLACKBAUD_CLIENT_ID',
    'BLACKBAUD_CLIENT_SECRET',
    'BLACKBAUD_SUBSCRIPTION_KEY',
    'BLACKBAUD_REDIRECT_URI',
  ],
  endpoints: {
    constituents: {
      path: 'constituent/v1/constituents',
      page: SKY_PAGE,
      itemsPath: 'value',
    },
    gifts: {
      path: 'gift/v1/gifts',
      page: SKY_PAGE,
      itemsPath: 'value',
    },
  },
  entities: {
    constituent: {
      from: 'constituents',
      map: {
        external_id: 'id',
        // `mapBlackbaudConstituent` reads `type` and treats the literal string
        // 'organization' (case-insensitively) as the organization flag, falling
        // back to the shared first/last/org heuristic for anything else. Naming
        // the field the decision reads is the honest source path; the decoding
        // stays in the mapper.
        entity_type: 'type',
        // SKY names these `first` and `last`, not `first_name` / `last_name`.
        first_name: 'first',
        last_name: 'last',
        // SKY's `name` is the constituent's full display name for a person and
        // the organization's name for an organization. The mapper lands it on
        // `name` unconditionally and on `org_name` only when `type` says
        // organization, which is why both fields read the same source path.
        name: 'name',
        org_name: 'name',
        // The list record carries the primary email and phone as objects, and
        // the mapper reads one field out of each.
        email: 'email.address',
        phone: 'phone.number',
        address_line1: 'address.address_lines',
        address_city: 'address.city',
        address_state: 'address.state',
        address_zip: 'address.postal_code',
        source_updated_at: 'date_modified',
      },
      unmapped: {
        notes_summary:
          "Raiser's Edge notes live on the per-constituent /constituent/v1/constituents/{id}/notes endpoint, so reading them would cost one request per constituent on top of the list walk",
        tags: 'SKY exposes constituent codes and custom fields as their own per-constituent endpoints rather than as fields on the list record, so the constituents walk has no tag list to carry and the crm_contacts row defaults tags to an empty array',
      },
    },
    gift: {
      from: 'gifts',
      map: {
        external_id: 'id',
        // The gift amount arrives as `{ value, currency }`. The path reads the
        // value; `transforms` below gives its unit. A transform could not reach
        // a nested value before T296 let a field carry a path and a transform
        // together, which is why this used to be a bare path.
        amount: 'amount.value',
        // `created_at` is canonically required and the row builders write
        // `received_date`; both deliberately read the same vendor field, exactly
        // as the LGL and HubSpot specs do, until the call sites that read
        // created_at as the gift date migrate.
        created_at: 'date',
        received_date: 'date',
        // The raw SKY gift status ('Active', 'Held', 'Written off', ...).
        // Decoding it to the CHECK-constrained pending/completed/refunded/failed
        // split is `normalizeDonationStatus` in mappers/rows.ts, which keeps the
        // raw status in raw_data.
        status: 'gift_status',
        // SKY returns the ids, not the display names: the mapper reads
        // campaign_id, appeal_id and fund_id straight onto these columns, so a
        // workspace sees Blackbaud's identifiers until a dimension walk resolves
        // them. Recording what the code does rather than what the column is
        // named for.
        campaign: 'campaign_id',
        appeal: 'appeal_id',
        fund: 'fund_id',
        source_updated_at: 'date_modified',
        // The donor link, and the same field `mapBlackbaudGift` reads. A SKY
        // gift names its constituent by the id the constituent list walk
        // returns as `id`, so the two sides join without translation.
        constituent_external_id: 'constituent_id',
      },
      transforms: {
        // SKY sends the value in decimal dollars, which `mapBlackbaudGift` keeps
        // through `money()`, and dollars are the canonical unit (see
        // `transforms.ts`).
        amount: 'parseAmount',
      },
      unmapped: {
        currency:
          'the gift amount object carries a currency alongside its value, but mapBlackbaudGift reads only the value, so declaring the path here would claim a column the sync never fills; rows default to USD downstream',
        payment_method:
          'a SKY gift records its tender under payments[].payment_method, a nested list the mapper does not read, and picking one payment off a multi-payment gift would misreport the rest',
        deductible_amount:
          'Blackbaud tracks the non-deductible portion on the gift receipt rather than on the gift record the list walk reads, so there is no figure on this response to carry',
        deposited_amount:
          'no bank-deposit figure exists on a SKY gift record; deposits reconcile through Financial Edge and the finance connector rather than through the fundraising feed',
        recurring_series_id:
          "a Raiser's Edge recurring gift is its own record with its own id and the installments reference it through a link the list record does not include, so this feed has no series id to carry",
      },
    },
  },
  // No writeOperations: PROVIDER_DEFINITIONS.blackbaud declares none and the
  // adapter implements no writeRecord, so this connector is read-only and says so.
});
