/**
 * Built-in `rest_api_key` `ConnectorSpec` definitions for Donorbox, Ramp, Brex,
 * Eventbrite, MailerLite, Airtable, and Jotform. Validated by `defineConnector`.
 * No `any`. No em dashes.
 */
import { defineConnector } from './defineConnector.ts';
import type { ConnectorAuth, ConnectorSpec, EndpointSpec, EntityMapSpec } from './types.ts';

type EpTuple = [path: string, page: EndpointSpec['page'], itemsPath?: string, since?: string];
type EntTuple = [from: string, map: string, transforms?: string, unmapped?: string];
type SpecTuple = [
  slug: string,
  name: string,
  baseUrl: string,
  auth: ConnectorAuth,
  credentials: string[],
  eps: Record<string, EpTuple>,
  ents: Record<string, EntTuple>,
];

const kv = (s = ''): Record<string, string> =>
  s.trim()
    ? Object.fromEntries(
        s
          .trim()
          .split(/\s+/)
          .map((e) => e.split(':') as [string, string]),
      )
    : {};

const reasons = (s = ''): Record<string, string> =>
  s.trim()
    ? Object.fromEntries(
        s.split('|').map((item) => {
          const i = item.indexOf(':');
          return [item.slice(0, i).trim(), item.slice(i + 1).trim()];
        }),
      )
    : {};

const BEARER: ConnectorAuth = { style: 'bearer', from: 'apiKey' };
const BASIC: ConnectorAuth = { style: 'basic', user: 'apiUser', pass: 'apiKey' };
const pg = (style: 'page' | 'offset', param: string, sizeParam: string): EndpointSpec['page'] => ({
  style,
  param,
  sizeParam,
  size: 50,
});
const cur = (param: string, cursorPath: string, sizeParam?: string): EndpointSpec['page'] => ({
  style: 'cursor',
  param,
  cursorPath,
  ...(sizeParam ? { sizeParam, size: 50 } : {}),
});

const PER_PAGE_50 = pg('page', 'page', 'per_page');
const CURSOR_50 = cur('cursor', 'next_cursor', 'limit');
const RAMP_PAGE = cur('start', 'page.next', 'page_size');
const EB_PAGE = cur('continuation', 'pagination.continuation', 'page_size');

const RAW_SPECS: SpecTuple[] = [
  [
    'donorbox',
    'Donorbox',
    'https://donorbox.org/api/v1',
    BASIC,
    ['DONORBOX_API_USER', 'DONORBOX_API_KEY'],
    {
      donors: ['donors', PER_PAGE_50, undefined, 'updated_at_min'],
      donations: ['donations', PER_PAGE_50, undefined, 'date_from'],
    },
    {
      constituent: [
        'donors',
        'external_id:id entity_type:donor_type first_name:first_name last_name:last_name name:name email:email phone:phone org_name:employer address_line1:address address_city:city address_state:state address_zip:zip_code notes_summary:comment source_updated_at:updated_at',
        'email:normalizeEmail source_updated_at:isoTimestamp',
        'tags:Donorbox v1 donor records omit freeform tag arrays on donor lists',
      ],
      gift: [
        'donations',
        'external_id:id amount:amount created_at:donation_date received_date:donation_date currency:currency status:status campaign:campaign.name payment_method:donation_type deposited_amount:converted_net_amount source_updated_at:updated_at recurring_series_id:plan_id constituent_external_id:donor.id',
        'amount:parseAmount deposited_amount:parseAmount created_at:isoTimestamp received_date:isoTimestamp source_updated_at:isoTimestamp',
        'appeal:Donorbox donations link to campaigns rather than separate appeal codes | fund:Donorbox donations carry campaign designations rather than GL fund codes | deductible_amount:Donorbox v1 donation lists omit tax-deductible split amounts',
      ],
    },
  ],
  [
    'ramp',
    'Ramp',
    'https://api.ramp.com/developer/v1',
    BEARER,
    ['RAMP_API_KEY'],
    {
      accounts: ['accounting/gl-accounts', RAMP_PAGE, 'data', 'updated_after'],
      transactions: ['transactions', RAMP_PAGE, 'data', 'from_date'],
    },
    {
      financial_account: [
        'accounts',
        'external_id:id name:name number:code account_type:classification is_active:is_active source_updated_at:updated_at',
        'source_updated_at:isoTimestamp',
        'restriction:Ramp GL accounts carry classification codes rather than donor restriction flags | fund:Ramp GL accounts track expense categories rather than nonprofit fund dimensions | parent_account_id:Ramp v1 GL account lists omit parent hierarchy identifiers | balance:Ramp GL account metadata endpoints omit running ledger balances | currency:Ramp GL accounts inherit workspace currency rather than per-account codes',
      ],
      financial_transaction: [
        'transactions',
        'external_id:id posted_at:user_transaction_time amount:amount account_id:accounting_field_selections.0.id account_name:accounting_field_selections.0.name entry_type:state counterparty_name:merchant_name memo:memo reference:card_id currency:currency_code source_updated_at:updated_at',
        'amount:parseAmount posted_at:isoTimestamp source_updated_at:isoTimestamp',
        'functional_class:Ramp card transactions carry merchant categories rather than Form 990 classes | fund:Ramp card spend payloads omit restricted versus unrestricted fund tags | program_name:Ramp v1 card transaction lists omit nonprofit program area names | organization_id:Ramp transactions scope to the authenticated workspace token | reconciled:Ramp card feeds report settlement state rather than ledger reconciliation',
      ],
    },
  ],
  [
    'brex',
    'Brex',
    'https://platform.brexapis.com/v2',
    BEARER,
    ['BREX_API_KEY'],
    {
      accounts: ['accounts/card', CURSOR_50, 'items'],
      transactions: ['transactions/card/primary', CURSOR_50, 'items', 'posted_at_start'],
    },
    {
      financial_account: [
        'accounts',
        'external_id:id name:name account_type:status is_active:status balance:current_balance.amount currency:current_balance.currency',
        'balance:minorUnitsToMajor',
        'number:Brex v2 card account endpoints return opaque IDs rather than GL numbers | restriction:Brex corporate card accounts carry no donor restriction attributes | fund:Brex card account payloads omit nonprofit fund classifications | parent_account_id:Brex v2 card accounts are flat without parent account links | source_updated_at:Brex v2 card account summaries omit last-modified timestamps',
      ],
      financial_transaction: [
        'transactions',
        'external_id:id posted_at:posted_at_date amount:amount.amount account_id:card_id entry_type:type counterparty_name:merchant.raw_descriptor memo:description currency:amount.currency source_updated_at:initiated_at_date',
        'amount:minorUnitsToMajor posted_at:isoTimestamp source_updated_at:isoTimestamp',
        'account_name:Brex card transactions carry card_id references without inline account names | functional_class:Brex card transactions carry MCC codes rather than Form 990 classes | fund:Brex card transactions omit nonprofit restricted fund designations | program_name:Brex v2 card transaction lists omit program allocation names | organization_id:Brex transactions inherit organization scope from the bearer token | reference:Brex v2 card transactions identify entries by id without check numbers | reconciled:Brex card transaction endpoints omit ledger bank reconciliation flags',
      ],
    },
  ],
  [
    'eventbrite',
    'Eventbrite',
    'https://www.eventbriteapi.com/v3',
    BEARER,
    ['EVENTBRITE_API_KEY'],
    {
      attendees: ['organizations/me/attendees', EB_PAGE, 'attendees', 'changed_since'],
      orders: ['organizations/me/orders', EB_PAGE, 'orders', 'changed_since'],
    },
    {
      constituent: [
        'attendees',
        'external_id:id entity_type:resource_uri first_name:profile.first_name last_name:profile.last_name name:profile.name email:profile.email phone:profile.cell_phone org_name:profile.company address_line1:profile.addresses.home.address_1 address_city:profile.addresses.home.city address_state:profile.addresses.home.region address_zip:profile.addresses.home.postal_code source_updated_at:changed',
        'email:normalizeEmail source_updated_at:isoTimestamp',
        'notes_summary:Eventbrite attendee profiles omit free-text fundraising notes | tags:Eventbrite v3 attendee lists omit constituent tag arrays',
      ],
      gift: [
        'orders',
        'external_id:id amount:costs.gross.major_value created_at:created received_date:created currency:costs.gross.currency status:status campaign:event_id source_updated_at:changed constituent_external_id:id',
        'amount:parseAmount created_at:isoTimestamp received_date:isoTimestamp source_updated_at:isoTimestamp',
        'appeal:Eventbrite orders associate with event IDs rather than appeal codes | fund:Eventbrite orders omit accounting fund designations | payment_method:Eventbrite v3 order summaries omit payment instrument fields | deductible_amount:Eventbrite order gross totals omit tax-deductible splits | deposited_amount:Eventbrite payouts settle per event rather than per order | recurring_series_id:Eventbrite ticket orders are one-time without recurring plans',
      ],
    },
  ],
  [
    'mailerlite',
    'MailerLite',
    'https://connect.mailerlite.com/api',
    BEARER,
    ['MAILERLITE_API_KEY'],
    { subscribers: ['subscribers', cur('cursor', 'meta.next_cursor', 'limit'), 'data'] },
    {
      constituent: [
        'subscribers',
        'external_id:id entity_type:status first_name:fields.name last_name:fields.last_name email:email phone:fields.phone org_name:fields.company address_city:fields.city address_state:fields.state address_zip:fields.z_i_p source_updated_at:updated_at',
        'email:normalizeEmail name:joinName source_updated_at:isoTimestamp',
        'address_line1:MailerLite default subscriber fields omit street line 1 | notes_summary:MailerLite subscriber lists omit free-text CRM notes | tags:MailerLite groups query separately rather than flat tag arrays',
      ],
    },
  ],
  [
    'airtable',
    'Airtable',
    'https://api.airtable.com/v0',
    BEARER,
    ['AIRTABLE_API_KEY'],
    { bases: ['meta/bases', cur('offset', 'offset'), 'bases'] },
    {
      grant_application: [
        'bases',
        'external_id:id opportunity_title:name status:permissionLevel',
        '',
        'funder_name:Airtable base metadata lists workspace bases prior to table binding | opportunity_external_id:Airtable base discovery returns base IDs prior to table binding | program_external_id:Airtable base metadata omits internal program identifiers | amount_requested:Airtable base metadata omits monetary request columns | amount_awarded:Airtable base metadata omits award amount columns | currency:Airtable base metadata omits ISO currency fields | submitted_at:Airtable base metadata omits grant submission dates | decided_at:Airtable base metadata omits grant decision dates | deadline:Airtable base metadata omits grant deadline dates | period_start:Airtable base metadata omits grant period start dates | period_end:Airtable base metadata omits grant period end dates | source_updated_at:Airtable meta/bases responses omit updated timestamps | deleted_at:Airtable meta/bases responses omit deleted timestamps',
      ],
    },
  ],
  [
    'jotform',
    'Jotform',
    'https://api.jotform.com',
    { style: 'header', header: 'APIKEY', from: 'apiKey' },
    ['JOTFORM_API_KEY'],
    { submissions: ['user/submissions', pg('offset', 'offset', 'limit'), 'content'] },
    {
      constituent: [
        'submissions',
        'external_id:id entity_type:status name:answers.3.prettyFormat email:answers.4.answer phone:answers.5.prettyFormat source_updated_at:updated_at',
        'email:normalizeEmail source_updated_at:isoTimestamp',
        'first_name:Jotform submission summaries format full names per question ID | last_name:Jotform submission summaries format full names per question ID | org_name:Jotform submissions vary organization question IDs per form | address_line1:Jotform submissions nest street fields under question IDs | address_city:Jotform submissions nest city fields under question IDs | address_state:Jotform submissions nest state fields under question IDs | address_zip:Jotform submissions nest postal codes under question IDs | notes_summary:Jotform submission summaries omit CRM constituent notes | tags:Jotform submission lists omit constituent tag arrays',
      ],
    },
  ],
];

export const ADDITIONAL_BUILTIN_SPECS: Readonly<Record<string, Readonly<ConnectorSpec>>> =
  Object.freeze(
    Object.fromEntries(
      RAW_SPECS.map(([slug, name, baseUrl, auth, credentials, eps, ents]) => [
        slug,
        defineConnector({
          slug,
          name,
          vendor: name,
          transport: 'rest_api_key',
          baseUrl,
          auth,
          credentials,
          endpoints: Object.fromEntries(
            Object.entries(eps).map(([k, [path, page, itemsPath, since]]) => [
              k,
              { path, page, ...(itemsPath ? { itemsPath } : {}), ...(since ? { since } : {}) },
            ]),
          ),
          entities: Object.fromEntries(
            Object.entries(ents).map(([k, [from, map, tr, un]]): [string, EntityMapSpec] => [
              k,
              { from, map: kv(map), transforms: kv(tr), unmapped: reasons(un) },
            ]),
          ),
        }),
      ]),
    ),
  );
