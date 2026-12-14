/**
 * Mailchimp (Marketing API 3.0), as a connector spec.
 *
 * The second `rest_oauth` spec, written after HubSpot proved the runtime's
 * authorize seam in C0.2. Two things about Mailchimp differ from every spec
 * written so far, and both are the reason this file carries no `baseUrl` and no
 * `auth`:
 *
 * 1. **The host is per-organization.** Mailchimp is region-sharded. After the
 *    token exchange the adapter reads the OAuth `metadata` endpoint, stores the
 *    account's data center as `dc`, and every later request goes to
 *    `https://<dc>.api.mailchimp.com/3.0`. That value is read back out of the
 *    encrypted credential bag at fetch time, exactly as Salesforce's per-org
 *    instance URL is, so the spec cannot name a host.
 * 2. **The path is per-audience.** Members live under
 *    `lists/<listId>/members`, and the list ids are only known once the `lists`
 *    walk has run. An `EndpointSpec.path` is static, so the `members` endpoint
 *    declares the leaf and the adapter supplies `<base>/lists/<listId>` as the
 *    walk's base URL, one walk per audience. `fetchAll` already takes `baseUrl`
 *    per call for the same reason Salesforce does.
 *
 * ── The tokens ───────────────────────────────────────────────────────────────
 *
 * Mailchimp access tokens do not expire and there is no refresh grant, so
 * nothing here is HubSpot's 30-minute refresh problem. The adapter still passes
 * an `authorize` callback, and what it buys is stated where it is written
 * (`MailchimpAdapter.oauthHeaders`): a re-read of the stored credential, and
 * the runtime's own decisive error when the vendor rejects the token twice.
 * With no expiry to blame, a Mailchimp 401 means the grant was revoked in the
 * vendor's UI, and "authorize the connection again" is the correct and only
 * remedy.
 *
 * ── What the shipped adapter did instead ─────────────────────────────────────
 *
 * `fetchAllMembers` walked `count`/`offset` in a private loop capped at 100
 * pages, which at `count=1000` stopped without a word at a million members, and
 * treated any non-2xx as a thrown sync with no backoff at all: a single 429 on
 * page one of one audience failed every audience. The audiences themselves were
 * not paged, just `count=1000` and stop, which is the `BloomerangAdapter`
 * truncation in a different provider. `fetchAll` walks both now, honours
 * `Retry-After` on a 429, and reports the page ceiling as `truncated` instead of
 * swallowing it.
 *
 * Source paths were read off the live mapper (`mapMailchimpMember` in
 * `adapters/mappers/crmMappers.ts`) and the adapter's real fetch calls, not
 * guessed from vendor docs. Where the mapper genuinely carries no value, the
 * field says so under `unmapped` rather than staying silent, per the
 * completeness rule `defineConnector` enforces.
 */
import { defineConnector } from '../defineConnector.ts';

/**
 * Mailchimp pages every collection the same way: `count` plus `offset`, and the
 * records arrive under a key named for the collection. There is no cursor and
 * no next-page link, so the walk ends on a short page.
 *
 * The adapter asked for `count=1000`, which the runtime caps at
 * `MAX_PAGE_SIZE`; declaring 500 says what will actually be sent rather than
 * recording a number the transport will quietly reduce.
 */
const MC_PAGE = { style: 'offset', param: 'offset', sizeParam: 'count', size: 500 } as const;

export const mailchimpSpec = defineConnector({
  slug: 'mailchimp',
  name: 'Mailchimp',
  vendor: 'Mailchimp',
  transport: 'rest_oauth',
  // Names only, never values. The OAuth app credentials live in edge secrets
  // (none of the three is registered yet: see docs/integrations/CONNECTOR_SECRETS.md,
  // "the connectors with an adapter but no OAuth app"). The per-org access token
  // and the account's data center live encrypted on `connector_credentials`,
  // which no browser role can read.
  credentials: ['MAILCHIMP_CLIENT_ID', 'MAILCHIMP_CLIENT_SECRET', 'MAILCHIMP_REDIRECT_URI'],
  endpoints: {
    // The audiences. `fields=lists.id` is the adapter's own projection: the ids
    // are all it wants, and asking for the whole audience object per page is a
    // large response nobody reads. Walked with the same offset paging as the
    // members below, which the adapter did NOT do: it sent `count=1000` once
    // and stopped, so an org past a thousand audiences silently synced a
    // prefix of its audiences and then a complete prefix of each.
    lists: {
      path: 'lists?fields=lists.id',
      page: MC_PAGE,
      itemsPath: 'lists',
    },
    // Resolved against `<base>/lists/<listId>`, supplied per walk by the
    // adapter. See the header: an audience id is not known until the `lists`
    // walk has run, so it cannot be written into a static path here.
    members: {
      path: 'members',
      page: MC_PAGE,
      itemsPath: 'members',
    },
    // No `since` on either endpoint. Mailchimp does filter members by
    // `since_last_changed`, but `MailchimpAdapter.incrementalSync` delegates
    // straight to `fullSync` and has never sent one. Declaring it here would
    // make the runtime start sending a filter no code has ever exercised, on
    // the strength of a vendor-doc claim this cell cannot check against a live
    // response. It belongs in the cell that makes incremental sync real.
  },
  entities: {
    constituent: {
      from: 'members',
      map: {
        // `mapMailchimpMember` falls back to email_address when id is absent.
        external_id: 'id',
        // NOTHING on a Mailchimp member record carries a person/organization
        // flag, so unlike HubSpot's `company` or LGL's `org_name` there is no
        // field here whose value a mapper could decode. An audience member IS a
        // subscribed email address, and `mapMailchimpMember` writes 'person'
        // unconditionally for every record. The field named is that subscriber
        // identity, because a required canonical field cannot be declared
        // unmapped and naming a vendor field that "carries the type" would be a
        // claim no response supports. Read this entry as: constant, by the
        // shape of the endpoint.
        entity_type: 'email_address',
        // Mailchimp's default merge fields. FNAME, LNAME, PHONE and ADDRESS are
        // the audience defaults; an org that renamed or removed them leaves
        // these empty, which the mapper already handles by returning undefined.
        first_name: 'merge_fields.FNAME',
        last_name: 'merge_fields.LNAME',
        email: 'email_address',
        phone: 'merge_fields.PHONE',
        address_line1: 'merge_fields.ADDRESS.addr1',
        address_city: 'merge_fields.ADDRESS.city',
        address_state: 'merge_fields.ADDRESS.state',
        address_zip: 'merge_fields.ADDRESS.zip',
        // Mailchimp sends `[{ id, name }]` here. `tagList` in
        // `mappers/canonical.ts` reads the `name` off each object, which is why
        // this is a source path and not the shared `toStringArray` transform:
        // that transform would drop every object-shaped tag on the floor. The
        // decoding stays in the mapper, as it does for HubSpot's entity_type.
        tags: 'tags',
        source_updated_at: 'last_changed',
      },
      unmapped: {
        name: 'Mailchimp keeps the subscriber name in the FNAME and LNAME merge fields and the mapper keeps them separate; the display name is joined downstream',
        org_name:
          'a Mailchimp audience member is an individual subscriber and the member record has no company field by default; an org that added a COMPANY merge field would be per-account, and the mapper reads none',
        notes_summary:
          'Mailchimp notes are their own per-member sub-resource (lists/<id>/members/<hash>/notes), so reading them would cost one request per subscriber',
      },
    },
    // No gift entity. Mailchimp is marketing: an audience has no transaction on
    // it, and PROVIDER_DEFINITIONS.mailchimp lists 'audience', 'member' and
    // 'campaign' as its source objects. Campaign analytics are reports, not
    // canonical records, and nothing in the mapper layer reads them today.
  },
  // No writeOperations: PROVIDER_DEFINITIONS.mailchimp declares none and the
  // adapter implements no writeRecord, so this connector is read-only and says
  // so. The catalog row's `direction: 'two_way'` is older than that check and
  // is not evidence of a write path.
});
