import type { ConnectorProfile } from '../profile.ts';
import {
  EVERYACTION_CONTACTS,
  EVERYACTION_CONTRIBUTIONS,
  KEELA_CONTACTS,
  KEELA_DONATIONS,
  VIRTUOUS_CONTACTS,
  VIRTUOUS_GIFTS,
  WILDAPRICOT_CONTACTS,
} from './crm-more-midmarket.ts';

// Re-exported so every consumer keeps importing these from the family module.
export {
  EVERYACTION_CONTACTS,
  EVERYACTION_CONTRIBUTIONS,
  KEELA_CONTACTS,
  KEELA_DONATIONS,
  VIRTUOUS_CONTACTS,
  VIRTUOUS_GIFTS,
  WILDAPRICOT_CONTACTS,
};

/**
 * Donor CRMs, part two: Raiser's Edge, and the five that do not follow it.
 *
 * Read `crm.ts` first. It holds the family header and the four rules every
 * profile in both files obeys, including the reason `person_id` on a gift is
 * the most important line in each of these. The immediate reason for a second
 * file is the 400-line cap, but the seam is not arbitrary.
 *
 * The five tools in `crm.ts` all implement Blackbaud's Fund / Campaign / Appeal
 * vocabulary, under those names or a thin rename of them. The six here do not,
 * and each breaks it differently, which is exactly why each needs an authored
 * profile rather than a regex:
 *
 *   Raiser's Edge INVENTED it, and adds a fourth level, Package, under Appeal.
 *   It is here as the origin, next to the tools that diverge from it.
 *
 *   Salesforce NPSP has Campaign and nothing else. The object literally named
 *   Fund is labelled DEPRECATED in NPSP's own metadata.
 *
 *   Virtuous renamed the whole taxonomy: money goes to a Project, and the
 *   campaign is derived from the gift's Segment rather than stated on the gift.
 *
 *   EveryAction/Bonterra has TWO fund-shaped columns, Designation and General
 *   Ledger Fund, which are the donor's restriction and the accounting bucket.
 *
 *   Keela has no Fund at all. Impact Area does that job, and the donation
 *   schema changes by country because receipting law does.
 *
 *   Wild Apricot has no designation vocabulary whatsoever, because it is
 *   association management rather than fundraising software.
 *
 * The first three also share a practical problem: the export is a report the
 * ORG built, so two nonprofits on the same product hand you different header
 * sets. That is why the signatures below hang on columns an admin would never
 * rename (`Close Date`, `Constituent ID`, `Transaction Source`).
 */

/* ── Salesforce NPSP ─────────────────────────────────────────────────────────
 *
 * Two header dialects for one system, and both must match the same profile: a
 * report export carries LABELS ("Close Date", "Mailing Street") and a Data
 * Loader export carries API NAMES ("CloseDate", "MailingStreet"). This costs
 * nothing, because `normalizeHeader` strips non-alphanumerics before comparing,
 * so "Close Date" and "CloseDate" are already the same key. Where the two
 * genuinely differ ("Mailing Zip/Postal Code" vs "MailingPostalCode") both are
 * listed.
 */

export const SALESFORCE_NPSP_CONTACTS: ConnectorProfile = {
  connector: 'salesforce',
  exportName: 'Contact report',
  // "Mailing Street" + "Mailing City" is a Salesforce-ism no other tool in this
  // family uses. "Last Name" alone would claim half the sector.
  signature: ['Last Name', 'Mailing Street', 'Mailing City'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Contact ID', 'ContactId', 'Id'],
      fields: [
        { to: 'first_name', from: ['First Name', 'FirstName'] },
        { to: 'last_name', from: ['Last Name', 'LastName'] },
        { to: 'full_name', from: ['Full Name', 'Name'] },
        { to: 'email', from: ['Email'] },
        // The stock label for `Phone` is "Business Phone", not "Phone".
        { to: 'phone', from: ['Business Phone', 'Phone', 'Mobile Phone', 'MobilePhone'] },
        { to: 'address_line1', from: ['Mailing Street', 'MailingStreet'] },
        { to: 'address_city', from: ['Mailing City', 'MailingCity'] },
        { to: 'address_state', from: ['Mailing State/Province', 'MailingState', 'Mailing State'] },
        {
          to: 'address_postal',
          from: ['Mailing Zip/Postal Code', 'MailingPostalCode', 'Mailing Postal Code'],
        },
        { to: 'address_country', from: ['Mailing Country', 'MailingCountry'] },
        { to: 'birth_date', from: ['Birthdate', 'Birth Date'], transforms: [{ kind: 'date' }] },
        // Salesforce stores the NEGATIVE and so does the canonical model here,
        // which is the only reason this mapping is safe. See the polarity note
        // in `crm.ts`: there is no negation transform, so a positive-consent
        // column could not be filled from this without inverting it.
        {
          to: 'do_not_contact',
          from: ['Email Opt Out', 'HasOptedOutOfEmail'],
          transforms: [{ kind: 'boolean' }],
        },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'The Account this contact belongs to is not imported. In NPSP a Household Account and a real organization are the same object distinguished by record type, and the canonical model splits them into person.household_id and organization, so mapping AccountId to either one would file half the file wrongly.',
    'Affiliations, relationships and the NPSP rollup fields (total gifts, last gift date) are not imported. They are derived from the gift history, so they come back once the Opportunity report is imported.',
  ],
};

export const SALESFORCE_NPSP_OPPORTUNITIES: ConnectorProfile = {
  connector: 'salesforce',
  exportName: 'Opportunity report',
  // "Close Date" is unmistakably Salesforce and survives both dialects. Pairing
  // it with "Amount" is enough; adding "Stage" would break the Data Loader
  // dialect, where the column is "StageName".
  signature: ['Close Date', 'Amount'],
  objects: [
    {
      object: 'gift',
      externalIdFrom: ['Opportunity ID', 'OpportunityId', 'Id'],
      fields: [
        { to: 'amount', from: ['Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Close Date', 'CloseDate'], transforms: [{ kind: 'date' }] },
        {
          to: 'person_id',
          from: ['npsp__Primary_Contact__c', 'Primary Contact ID', 'Contact ID', 'ContactId'],
        },
        // Stock NPSP keeps the payment method on the Payment object
        // (`npe01__OppPayment__c`), NOT on the Opportunity. Orgs routinely add
        // their own Opportunity field and copy it across, so this matches when
        // it is present and stays empty when it is not, rather than pretending
        // an Opportunity report can answer a question it does not hold.
        { to: 'payment_method', from: ['Payment Method', 'npe01__Payment_Method__c'] },
        { to: 'currency', from: ['CurrencyIsoCode', 'Currency ISO Code'] },
        {
          // NPSP ships these as Opportunity record types. "Major Gift" and
          // "Matching Gift" are both ordinary cash to the canonical model; the
          // distinction they carry is about who solicited it, not what it is.
          to: 'kind',
          from: ['Type', 'Record Type', 'Opportunity Record Type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                donation: 'donation',
                'major gift': 'donation',
                'matching gift': 'donation',
                grant: 'grant_payment',
                'in-kind gift': 'in_kind',
                membership: 'membership',
              },
            },
          ],
          default: 'donation',
        },
      ],
    },
    { object: 'campaign', fields: [{ to: 'name', from: ['Campaign', 'Campaign Name'] }] },
  ],
  knownGaps: [
    'STAGE IS NOT READ. Every row in the file becomes a gift, including open pipeline and Closed Lost. NPSP marks a received gift Closed Won, so filter the report to that before exporting or the total will count money nobody sent.',
    'NPSP HAS NO FUND. The Fund / Campaign / Appeal triple the rest of this sector runs on collapses to Campaign alone. The object literally named Fund is labelled DEPRECATED-Fund in NPSP metadata; designations now live in General Accounting Units and GAU Allocations, which are separate objects and not columns on this report. Whatever the org used instead is org-local and cannot be profiled, so it is preserved verbatim in the residue.',
    'Payments are a separate NPSP object, so a partially paid Opportunity reads at its full amount rather than at what has actually arrived, and the payment method usually is not on this report at all.',
  ],
};

/* ── Blackbaud Raiser's Edge NXT ─────────────────────────────────────────────
 *
 * RE is where the sector's vocabulary came from. Fund / Campaign / Appeal /
 * Package is Blackbaud's four-level hierarchy, Package being a subdivision of
 * Appeal, and most of the other tools in these two files implement the first
 * three of it under the same names. That is why "Gift Amount" and "Gift Type"
 * alone cannot sign this export: Little Green Light uses the identical pair.
 *
 * RE also carries FOUR naming layers for one database, and picking the wrong
 * one is how a mapper written from documentation fails on a real file:
 *
 *   the RE7 record labels     Gift date, Amount, Gift type, Pay method
 *   the RE7 Export module     Gift Date, Gift Amount, Gift Type, Payment Method
 *   the RE7 coded headers     CnBio_ID, CnBio_Surname, Gf_Gift_ID
 *   RE NXT web lists          System record ID, lowercase r
 *
 * These profiles target the Export module layer, because that is the one an
 * org actually hands over, and list the record labels alongside. `Lookup ID`
 * is deliberately NOT the signature even though it is the obvious choice: it
 * is SKY API and NXT vocabulary, and the RE7 database view calls the same
 * value `Constituent ID`. It stays as an accepted alias.
 */

export const BLACKBAUD_RE_CONSTITUENTS: ConnectorProfile = {
  connector: 'blackbaud',
  exportName: 'Constituent export',
  // "Key Indicator" (individual vs organization) and "Primary Addressee" are
  // Blackbaud's own words and appear in no other tool in this family.
  signature: ['Constituent ID', 'Key Indicator', 'Primary Addressee'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Constituent ID', 'System Record ID', 'Lookup ID', 'Import ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name', 'Surname'] },
        { to: 'full_name', from: ['Sort Name', 'Organization Name', 'Name'] },
        { to: 'email', from: ['Email Address', 'Preferred Email', 'Email'] },
        { to: 'phone', from: ['Phone Number', 'Preferred Phone', 'Phone'] },
        { to: 'address_line1', from: ['Address Line 1'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
        { to: 'address_postal', from: ['ZIP', 'Postcode', 'Postal Code'] },
        { to: 'address_country', from: ['Country'] },
        { to: 'birth_date', from: ['Birth Date'], transforms: [{ kind: 'date' }] },
        // "Type" here is the RE constituent code (Board, Alumni, Foundation,
        // Volunteer), which is exactly what `tags` describes. It is NOT
        // `roles`: `roles` is a closed canonical set, and this column holds
        // whatever the org typed into its own code table.
        { to: 'tags', from: ['Type', 'Constituent Codes'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'Nothing here fills do_not_contact. RE keeps suppression in solicit codes and per-channel rules that this export does not carry, and guessing from the Deceased or Anonymous flags would either mail someone who asked us not to or silence a donor who never did. Re-apply solicitations from RE before using an imported list.',
    'A coded export (CnBio_ID, CnBio_Surname, CnAdrPrf_City) will not match this profile. Those header names are configurable per export in the Header Field Names screen, so there is no fixed set to write down.',
    'Relationships, actions, notepads and media are not imported. RE stays the system of record for those.',
  ],
};

export const BLACKBAUD_RE_GIFTS: ConnectorProfile = {
  connector: 'blackbaud',
  exportName: 'Gift export',
  // "Gift Subtype" is what separates this from Little Green Light, whose gift
  // export uses the same two nouns for amount and type and has no subtype.
  signature: ['Constituent ID', 'Gift Amount', 'Gift Subtype'],
  objects: [
    {
      object: 'gift',
      externalIdFrom: ['Gift ID', 'System Record ID'],
      fields: [
        { to: 'amount', from: ['Gift Amount', 'Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Gift Date', 'Gift date'], transforms: [{ kind: 'date' }] },
        { to: 'person_id', from: ['Constituent ID', 'Lookup ID'] },
        // The one export in this family that states the DEDUCTIBLE half rather
        // than the non-deductible half. RE's receipt amount is what the org is
        // willing to receipt, which is the canonical field's definition, so
        // this maps straight across where Bloomerang's and DonorPerfect's
        // equivalents cannot. See rule 4 in `crm.ts`.
        {
          to: 'deductible_amount',
          from: ['Receipt Amount', 'Receipt amt'],
          transforms: [{ kind: 'money' }],
        },
        { to: 'payment_method', from: ['Payment Method', 'Pay method'] },
        { to: 'fund', from: ['Fund'] },
        { to: 'appeal', from: ['Appeal'] },
        { to: 'currency', from: ['Currency Amount'] },
        { to: 'is_anonymous', from: ['Anonymous'], transforms: [{ kind: 'boolean' }] },
        {
          // "Pay-Cash" is a pledge INSTALMENT and is real money. "Pledge" is
          // the promise and is not. They differ by one word in the same column,
          // and adding them together is how a capital campaign gets reported at
          // double its actual receipts. The MG prefix is a matching gift and
          // behaves the same way: MG Pledge is a promise, MG Pay-Cash is cash.
          to: 'kind',
          from: ['Gift Type', 'Gift type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                cash: 'donation',
                'pay-cash': 'donation',
                'mg pay-cash': 'donation',
                'stock/property (sold)': 'donation',
                'stock/property': 'donation',
                'gift-in-kind': 'in_kind',
                'pay-gift-in-kind': 'in_kind',
                pledge: 'other',
                'mg pledge': 'other',
                'recurring gift': 'other',
                'planned gift': 'other',
                'write off': 'other',
                amendment: 'other',
              },
            },
          ],
          default: 'donation',
        },
      ],
    },
    { object: 'campaign', fields: [{ to: 'name', from: ['Campaign'] }] },
  ],
  knownGaps: [
    'PLEDGES ARE IN THIS FILE. A row whose Gift Type is Pledge, MG Pledge or Recurring Gift is a promise rather than money received, and it lands as a gift with kind "other" because mappings run per column and cannot route a row to the pledge object by cell value. Read revenue from the Pay- rows, or filter Gift Type before exporting.',
    'Package, the fourth level under Appeal, has no canonical equivalent and is preserved verbatim in the residue. So are GL post status, batch number, gift subtype and reference.',
    'Soft credits come out of RE as their own export and are not in this one, so a gift credited to a spouse or a foundation officer shows only against the payer.',
  ],
};

export const CRM_PLATFORM_PROFILES: readonly ConnectorProfile[] = [
  SALESFORCE_NPSP_CONTACTS,
  SALESFORCE_NPSP_OPPORTUNITIES,
  BLACKBAUD_RE_CONSTITUENTS,
  BLACKBAUD_RE_GIFTS,
  VIRTUOUS_CONTACTS,
  VIRTUOUS_GIFTS,
  KEELA_CONTACTS,
  KEELA_DONATIONS,
  EVERYACTION_CONTACTS,
  EVERYACTION_CONTRIBUTIONS,
  WILDAPRICOT_CONTACTS,
];
