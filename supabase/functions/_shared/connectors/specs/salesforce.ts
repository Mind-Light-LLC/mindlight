/**
 * Salesforce (NPSP), as a connector spec.
 *
 * The shipped adapter issued three SOQL queries with
 * `ORDER BY LastModifiedDate DESC LIMIT 500` and never followed
 * `nextRecordsUrl`, so any org past 500 contacts, opportunities or campaigns
 * synced a recent prefix and reported success. The queries declared here drop
 * the LIMIT clauses, and the `next_url` paging style walks Salesforce's
 * `{done, records, nextRecordsUrl}` envelope to the end instead.
 *
 * The base URL is per-org (`account_metadata.instance_url`, recorded at OAuth
 * time), so it is supplied by the adapter at fetch time rather than declared
 * here. `nextRecordsUrl` comes back instance-relative and the runtime resolves
 * it against that base.
 *
 * Source paths were read off the live adapter (`SalesforceAdapter.fullSync` and
 * `processSyncData`), not guessed from vendor docs. Where the adapter genuinely
 * carries no value, the field says so under `unmapped` rather than staying
 * silent, per the completeness rule `defineConnector` enforces.
 */
import { defineConnector } from '../defineConnector.ts';

/** SOQL in a path stays readable here and URL-safe in the request. */
const soql = (query: string) =>
  `services/data/v59.0/query?q=${encodeURIComponent(query.replace(/\s+/g, ' ').trim())}`;

/** Every list endpoint pages the same way: walk nextRecordsUrl until absent. */
const SF_PAGE = { style: 'next_url', cursorPath: 'nextRecordsUrl' } as const;

export const salesforceSpec = defineConnector({
  slug: 'salesforce',
  name: 'Salesforce (NPSP)',
  vendor: 'Salesforce',
  transport: 'rest_oauth',
  // Names only, never values. The OAuth app credentials live in edge secrets;
  // the per-org tokens live encrypted on `integration_connectors`.
  credentials: ['SALESFORCE_CLIENT_ID', 'SALESFORCE_CLIENT_SECRET'],
  endpoints: {
    // ORDER BY is kept for a deterministic walk; the old LIMIT 500 is gone.
    contacts: {
      path: soql(`
        SELECT Id, FirstName, LastName, Email, Phone, MailingStreet, MailingCity,
               MailingState, MailingPostalCode, LastModifiedDate
        FROM Contact ORDER BY LastModifiedDate DESC
      `),
      page: SF_PAGE,
      itemsPath: 'records',
    },
    opportunities: {
      path: soql(`
        SELECT Id, Name, Amount, StageName, CloseDate, LastModifiedDate, CampaignId,
               Campaign.Name, AccountId, Account.Name
        FROM Opportunity ORDER BY LastModifiedDate DESC
      `),
      page: SF_PAGE,
      itemsPath: 'records',
    },
    campaigns: {
      path: soql(`
        SELECT Id, Name, IsActive, LastModifiedDate
        FROM Campaign ORDER BY LastModifiedDate DESC
      `),
      page: SF_PAGE,
      itemsPath: 'records',
    },
  },
  entities: {
    constituent: {
      from: 'contacts',
      map: {
        external_id: 'Id',
        // Every query row carries attributes.type ('Contact'); decoding that to
        // the canonical person/organization split belongs in the mapper, which
        // today records every Contact as a person.
        entity_type: 'attributes.type',
        first_name: 'FirstName',
        last_name: 'LastName',
        email: 'Email',
        phone: 'Phone',
        address_line1: 'MailingStreet',
        address_city: 'MailingCity',
        address_state: 'MailingState',
        address_zip: 'MailingPostalCode',
        source_updated_at: 'LastModifiedDate',
      },
      unmapped: {
        name: 'the SOQL selects FirstName and LastName separately; the display name is joined downstream',
        org_name:
          'a Contact belongs to an Account, which the contact query does not join; org names arrive on the opportunity feed via Account.Name',
        notes_summary:
          'Salesforce notes are separate ContentNote records reached by their own query, not fields on the Contact',
        tags: 'Salesforce topics and campaign membership are separate junction objects, not fields on the Contact record',
      },
    },
    gift: {
      from: 'opportunities',
      map: {
        external_id: 'Id',
        // Where the opportunity's money lives; `transforms` below gives its unit.
        amount: 'Amount',
        // The adapter lands CloseDate on created_at; see the note in LGLAdapter
        // about migrating consumers to received_date.
        created_at: 'CloseDate',
        // The stage genuinely arrives here; decoding 'Closed Won' to the
        // canonical completed/pending split is the adapter's job.
        status: 'StageName',
        campaign: 'Campaign.Name',
        source_updated_at: 'LastModifiedDate',
      },
      transforms: {
        // Opportunity.Amount is a Currency field in decimal dollars, which
        // `SalesforceAdapter.processSyncData` writes to donations.amount
        // unconverted, and dollars are the canonical unit (see `transforms.ts`).
        amount: 'parseAmount',
      },
      unmapped: {
        currency:
          'the query does not select CurrencyIsoCode, which only exists on multi-currency orgs; rows default to USD downstream',
        received_date:
          'CloseDate already feeds created_at; the adapter has not yet migrated consumers onto a separate received_date column',
        appeal:
          'Salesforce has no appeal field on Opportunity; appeal-style segmentation rides the Campaign hierarchy, already mapped to campaign',
        fund: 'NPSP tracks funds as GAU allocations, a separate object the opportunity query does not select',
        payment_method:
          'payment method lives on the NPSP Payment object (npe01__OppPayment__c), not on the Opportunity record',
        deductible_amount:
          'no deductible figure exists on the base Opportunity; NPSP records it on the Payment object',
        deposited_amount:
          'no bank-deposit figure exists on the Opportunity; deposits reconcile through payment and bank objects',
        recurring_series_id:
          'NPSP links recurring gifts via npe03__Recurring_Donation__c, which the opportunity query does not select',
        constituent_external_id:
          'the opportunity query does select AccountId, but that is an Account id (001...) while the constituent entity above is keyed on Contact.Id (003...), so mapping it would produce a link donorLookup can never resolve while silencing the adapter warning that says the gifts are unattributed; the honest join is Contact through npe01 or a Contact-shaped constituent feed, and both are query changes rather than a path',
      },
    },
    fundraising_dimension: {
      from: 'campaigns',
      map: {
        // Arrives as 'Campaign' on every query row; canonicalizing the label is
        // the mapper's concern.
        dimension_type: 'attributes.type',
        external_id: 'Id',
        name: 'Name',
        // A boolean; decoding to the canonical active/inactive status belongs
        // in the mapper.
        status: 'IsActive',
        source_updated_at: 'LastModifiedDate',
      },
    },
  },
  // Mirrors PROVIDER_DEFINITIONS.salesforce; the requests are built by
  // `writeMappers.ts` and executed by `SalesforceAdapter.writeRecord`.
  writeOperations: ['create_constituent', 'create_opportunity'],
});
