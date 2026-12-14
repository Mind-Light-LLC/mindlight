/**
 * HubSpot (CRM v3), as a connector spec.
 *
 * The first `rest_oauth` spec, and the reason C0.2 exists: the runtime used to
 * take pre-resolved headers only, so a token that expired mid-walk failed the
 * walk. HubSpot access tokens live 30 minutes, which makes it the provider
 * where that is not hypothetical, and it already had the cleanest refresh
 * (`BaseAdapter.withFreshAccessToken`), so it is the one the seam is proven on.
 *
 * The shipped adapter walked `paging.next.after` itself in a private loop
 * capped at 100 pages, which stopped without a word once it hit the cap and
 * treated a mid-walk failure as the end of the list when any record had already
 * arrived. The paging declared here is what `fetchAll` walks instead, and the
 * ceiling is reported as `truncated` rather than swallowed.
 *
 * The base URL is the same for every org (`https://api.hubapi.com/crm/v3/objects`)
 * but is still supplied by the adapter at fetch time, as Salesforce's per-org
 * instance URL is, so the runtime never carries a host.
 *
 * Source paths were read off the live mappers (`mapHubspotContact` and
 * `mapHubspotDeal` in `adapters/mappers/crmMappers.ts`) and the property lists
 * the adapter requests, not guessed from vendor docs. Where the mapper genuinely
 * carries no value, the field says so under `unmapped` rather than staying
 * silent, per the completeness rule `defineConnector` enforces.
 */
import { defineConnector } from '../defineConnector.ts';

/** Exactly the properties the adapter requested before this spec existed. */
const CONTACT_PROPS =
  'firstname,lastname,email,phone,company,address,city,state,zip,lastmodifieddate';
const DEAL_PROPS = 'dealname,amount,closedate,dealstage,hs_lastmodifieddate';

/**
 * HubSpot v3 pages every object list the same way: `limit` plus an opaque
 * `after`, and the response carries the next one at `paging.next.after`. The
 * last page simply omits `paging`, so the walk ends on the response rather than
 * on a short page.
 */
const HS_PAGE = {
  style: 'cursor',
  param: 'after',
  sizeParam: 'limit',
  size: 100,
  cursorPath: 'paging.next.after',
} as const;

export const hubspotSpec = defineConnector({
  slug: 'hubspot',
  name: 'HubSpot',
  vendor: 'HubSpot',
  transport: 'rest_oauth',
  // Names only, never values. The OAuth app credentials live in edge secrets;
  // the per-org access and refresh tokens live encrypted on
  // `connector_credentials`, which no browser role can read.
  credentials: ['HUBSPOT_CLIENT_ID', 'HUBSPOT_CLIENT_SECRET', 'HUBSPOT_REDIRECT_URI'],
  endpoints: {
    contacts: {
      path: `contacts?properties=${encodeURIComponent(CONTACT_PROPS)}`,
      page: HS_PAGE,
      itemsPath: 'results',
    },
    deals: {
      path: `deals?properties=${encodeURIComponent(DEAL_PROPS)}`,
      page: HS_PAGE,
      itemsPath: 'results',
    },
  },
  entities: {
    constituent: {
      from: 'contacts',
      map: {
        external_id: 'id',
        // HubSpot has no person/organization flag on a contact. `mapHubspotContact`
        // decides from this field: a record carrying a company and no first or
        // last name is recorded as an organization, everything else as a person.
        // Naming the field the decision reads is the honest source path; the
        // decoding itself stays in the mapper.
        entity_type: 'properties.company',
        first_name: 'properties.firstname',
        last_name: 'properties.lastname',
        email: 'properties.email',
        phone: 'properties.phone',
        org_name: 'properties.company',
        address_line1: 'properties.address',
        address_city: 'properties.city',
        address_state: 'properties.state',
        address_zip: 'properties.zip',
        source_updated_at: 'properties.lastmodifieddate',
      },
      unmapped: {
        name: 'HubSpot stores firstname and lastname separately and the mapper keeps them separate; the display name is joined downstream',
        notes_summary:
          'HubSpot notes are engagement objects reached through the associations API, not properties on the contact, so reading them would cost one request per contact',
        tags: 'HubSpot segments contacts with lists and workflow membership, which are separate objects; the contact property bag carries no tag list, and the crm_contacts row defaults tags to an empty array',
      },
    },
    gift: {
      from: 'deals',
      map: {
        external_id: 'id',
        // Where the deal's money lives; `transforms` below gives its unit.
        amount: 'properties.amount',
        // The mapper lands closedate on received_date and the row builder writes
        // that column; created_at is required canonically and reads the same
        // vendor field, exactly as the Bloomerang spec does with Date.
        created_at: 'properties.closedate',
        received_date: 'properties.closedate',
        // The raw stage arrives here ('closedwon', 'appointmentscheduled', ...).
        // Decoding it to the CHECK-constrained pending/completed/failed split is
        // `hubspotDealStatus` in the adapter, which keeps the raw stage in raw_data.
        status: 'properties.dealstage',
        // The mapper reads campaign_name and falls back to campaign; neither is
        // a standard HubSpot deal property, so both are only present on accounts
        // that added them, and a stock account leaves this empty.
        campaign: 'properties.campaign_name',
        source_updated_at: 'properties.hs_lastmodifieddate',
      },
      transforms: {
        // HubSpot sends the deal amount as a decimal-dollar string ('250.00'),
        // which `mapHubspotDeal` keeps through `money()`, and dollars are the
        // canonical unit (see `transforms.ts`). T296 settled the divergence
        // this spec used to record: every spec now says dollars.
        amount: 'parseAmount',
      },
      unmapped: {
        currency:
          'the adapter does not request deal_currency_code, which only carries a value on accounts with multi-currency enabled; rows default to USD downstream',
        appeal:
          'HubSpot has no appeal concept on a deal; appeal-style segmentation lives in Marketing Hub campaigns, a separate object this feed does not read',
        fund: 'a HubSpot deal carries no fund or designation, so restricted-fund tracking would be a per-account custom property rather than a field to map',
        payment_method:
          'payment method lives on the Commerce Hub payment and quote objects, not on the deal record the sync reads',
        deductible_amount:
          'HubSpot has no deductible figure on a deal; a nonprofit tracking one keeps it in a custom property that differs per account',
        deposited_amount:
          'no bank-deposit figure exists on a deal; deposits reconcile through the finance connector rather than the CRM',
        recurring_series_id:
          'HubSpot models recurring revenue on line items with billing terms rather than a series id on the deal, so there is no id on this record to carry',
        constituent_external_id:
          'a deal is linked to its contact by an ASSOCIATION, not by a property: the deal record carries no contact id at all, and the sync requests only properties (DEAL_PROPS above), so there is nothing on this response to read; reaching the link means asking the associations API per deal or requesting associations on the list, which is a request-shape change rather than a path',
      },
    },
  },
  // No writeOperations: PROVIDER_DEFINITIONS.hubspot declares none and the
  // adapter implements no writeRecord, so this connector is read-only and says so.
});
