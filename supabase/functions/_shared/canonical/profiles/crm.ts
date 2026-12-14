import type { ConnectorProfile } from '../profile.ts';
import { CRM_PLATFORM_PROFILES } from './crm-more.ts';

/**
 * Donor CRMs: the systems that already hold the org's giving history.
 *
 * This is the family the canonical model was written for. Changing fundraising
 * software is the most expensive migration in the sector, and the reason is not
 * the volume of the data. It is that a dozen vendors have a dozen words for the
 * same six facts, so every migration is a bespoke mapping exercise somebody
 * bills for. These profiles are that exercise, written once, in public.
 *
 * ── Four rules every profile in this file and in `crm-more.ts` follows ───────
 *
 * 1. THE GIFT CARRIES THE DONOR'S SOURCE ID, NOT THE DONOR. `gift.person_id` is
 *    an id reference, and the identity spine in `schema/types.ts` says a
 *    record's identity is (external_id, source). So a gift profile maps
 *    `person_id` from the CONSTITUENT id column of the gift export, which is
 *    the same value the constituent export writes as that person's
 *    `external_id`. Import both files from the same tool and they join with no
 *    matching heuristic and no fuzzy name comparison. That single mapping is
 *    what makes two exports one database, and it is the most important line in
 *    each of these profiles.
 *
 * 2. A CAMPAIGN NAME IS NOT A CAMPAIGN ID. Every tool here has a "Campaign"
 *    column and it holds a name, but `gift.campaign_id` points at a campaign
 *    record. Rather than drop the column or lie about the field, each gift
 *    profile also emits a `campaign` object carrying just the name. The intake
 *    synthesizes that record's id by hashing its values, so the same campaign
 *    name across ten thousand gift rows collapses to one record. A row whose
 *    campaign cell is empty produces one rejected campaign with the reason
 *    stated; the gift itself still lands.
 *
 * 3. POLARITY IS NEVER INVERTED. The transform set has no negation, on purpose.
 *    So a column stating the NEGATIVE ("No Mail", "Email Opt Out") may only
 *    fill `do_not_contact`, and a column stating the POSITIVE may only fill
 *    `consent_email`. Where a tool states suppression as a list of channels
 *    rather than a flag, nothing is mapped and the gap says so, because
 *    guessing here either mails someone who asked us not to or silences a donor
 *    who never did.
 *
 * 4. THE DEDUCTIBLE HALF IS STATED IN TWO OPPOSITE WAYS. Little Green Light,
 *    Bloomerang and Raiser's Edge write the DEDUCTIBLE portion, so it maps
 *    straight across. DonorPerfect writes `fmv`, the fair market value of what
 *    the donor received, which is the NON-deductible complement. The profile
 *    format has no arithmetic, so that column cannot be mapped at all; it stays
 *    in the residue and the gap names it. On a $500 gala ticket the difference
 *    between those two readings is $300 on a receipt that looks fine either
 *    way, which is why none of this is inferred by regex.
 *
 * ── Why the signatures look paranoid ────────────────────────────────────────
 *
 * `normalizeHeader` strips case and punctuation, so "Gift date" (Little Green
 * Light), "Gift Date" (Raiser's Edge) and "gift_date" (DonorPerfect) are all
 * the same key. Three of these tools would otherwise claim each other's files.
 * Each signature therefore includes one header that is unmistakably that
 * vendor's own: `Engagement Level`, `opt_line`, `LGL constituent ID`,
 * `Lookup ID`, `Close Date`.
 */

/* ── Bloomerang ──────────────────────────────────────────────────────────────
 *
 * Bloomerang has two export paths and they do NOT share a vocabulary. Data
 * Tools > Export produces a zip of per-object CSVs whose header rows Bloomerang
 * does not publish; the report builder produces columns from a catalog that it
 * does. These profiles are written against the documented report columns, which
 * is the honest choice: a profile written against headers nobody published
 * would be a guess wearing an authored profile's clothes.
 */

export const BLOOMERANG_CONSTITUENTS: ConnectorProfile = {
  connector: 'bloomerang',
  exportName: 'Constituent report',
  // "Engagement Level" is Bloomerang's own retention score (Cold, Cool, Warm,
  // Hot, On Fire). No other tool in the sector has a column by that name.
  signature: ['Account Number', 'Engagement Level'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Account Number'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'full_name', from: ['Name', 'Formal Name', 'Sort Name'] },
        { to: 'email', from: ['Email Address', 'Home Email', 'Work Email'] },
        { to: 'phone', from: ['Phone Number', 'Home Phone Number', 'Mobile Phone Number'] },
        { to: 'address_line1', from: ['Street', 'Home Address'] },
        { to: 'address_city', from: ['City', 'Home City'] },
        { to: 'address_state', from: ['State', 'Home State'] },
        { to: 'address_postal', from: ['ZIP Code', 'Home ZIP Code'] },
        { to: 'birth_date', from: ['Birthdate'], transforms: [{ kind: 'date' }] },
        // "Groups" is Bloomerang's free-label field and is what `tags` means.
        // "Engagement Level" is deliberately NOT mapped here: it is a score
        // Bloomerang computes, not a label the org chose, and filing it as a
        // tag would make Bloomerang's opinion look like the org's own.
        { to: 'tags', from: ['Groups'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'Contact restrictions are NOT imported. Bloomerang states them as a list of channels in one cell ("Do Not Call, Do Not Mail, Do Not Solicit") plus a separate Email Interest Type, and the canonical model carries one boolean. Collapsing a channel list into that flag would either over-suppress a reachable donor or under-suppress one who opted out, so the cell is preserved verbatim in the residue instead.',
    'Engagement Level, Generosity and Giving Level are scores Bloomerang derives from the giving history rather than facts about the person. They have no canonical home and ride along in the residue.',
    'This profile matches the report builder. The Data Tools export zip is a different, unpublished set of headers and will fall through to inference.',
  ],
};

export const BLOOMERANG_TRANSACTIONS: ConnectorProfile = {
  connector: 'bloomerang',
  exportName: 'Transaction report',
  signature: ['Transaction Number', 'Non-deductible Amount'],
  objects: [
    {
      object: 'gift',
      externalIdFrom: ['Transaction Number'],
      fields: [
        { to: 'amount', from: ['Amount', 'Payment Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Date'], transforms: [{ kind: 'date' }] },
        // Bloomerang is one of the few that publishes BOTH halves of the split.
        // Only the deductible one is taken; see rule 4 in the header for why
        // "Non-deductible Amount" cannot be mapped even though it is right there.
        { to: 'deductible_amount', from: ['Deductible Amount'], transforms: [{ kind: 'money' }] },
        { to: 'fee_amount', from: ['Fee Amount'], transforms: [{ kind: 'money' }] },
        { to: 'payment_method', from: ['Method'] },
        { to: 'fund', from: ['Fund'] },
        { to: 'appeal', from: ['Appeal'] },
        { to: 'person_id', from: ['Account Number'] },
        {
          // The column is called "Type", not "Transaction Type". A Schedule row
          // is the standing commitment, not a payment against it, so it is
          // never revenue. See the first gap below.
          to: 'kind',
          from: ['Type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                donation: 'donation',
                'pledge payment': 'donation',
                'recurring donation payment': 'donation',
                'membership payment': 'membership',
                pledge: 'other',
                'recurring donation schedule': 'other',
                'membership schedule': 'other',
                'soft credit': 'other',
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
    'PROMISES ARE IN THIS FILE. Pledge, Recurring Donation Schedule and Membership Schedule rows are commitments rather than money received, and they land as gifts with kind "other" because mappings run per column and cannot route a row to the pledge object by cell value. Sum the file without filtering Type and you count the schedule and every payment against it.',
    'The donor is only attached when whoever built the report added the constituent Account Number to it. Without that column the gift lands unattached and the Donor Name cell stays in the residue, because a name is not an identity.',
    'Tributes, soft credit names, refund status and the QuickBooks posting columns are preserved verbatim but not mapped.',
  ],
};

/* ── DonorPerfect ────────────────────────────────────────────────────────────
 *
 * DonorPerfect exports the underlying `dp` and `dpgift` column names, or the
 * Screen Designer LABELS for the same columns, depending on which export the
 * org runs. Both dialects are listed. Two traps live in this schema and both
 * are the kind that produce a number rather than an error:
 *
 *   `gift_type` is NOT what the gift is. It is a per-client code table holding
 *   the tender (CK, CA, CC, ACH), so it fills `payment_method`. What the row IS
 *   lives in `record_type`. Reading these two the wrong way round is the
 *   classic DonorPerfect migration defect.
 *
 *   `record_type` = 'M' means MAIN GIFT OF A SPLIT, not membership. Several
 *   third-party integration docs say membership; the vendor's own XML API
 *   manual says main-of-split. The consequence is in the gaps below and it is
 *   a double count, not a mislabel.
 */

export const DONORPERFECT_DONORS: ConnectorProfile = {
  connector: 'donorperfect',
  exportName: 'Donor export',
  // `opt_line` is DonorPerfect's "Optional Line", the extra addressee line above
  // the street address. Nothing else in the sector has it.
  signature: ['donor_id', 'opt_line', 'nomail'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['donor_id'],
      fields: [
        { to: 'first_name', from: ['first_name'] },
        { to: 'last_name', from: ['last_name'] },
        { to: 'full_name', from: ['donor_name', 'Organization Name'] },
        { to: 'email', from: ['email'] },
        { to: 'phone', from: ['home_phone', 'mobile_phone', 'business_phone'] },
        { to: 'address_line1', from: ['address'] },
        { to: 'address_city', from: ['city'] },
        { to: 'address_state', from: ['state'] },
        { to: 'address_postal', from: ['zip', 'ZIP/Postal'] },
        { to: 'address_country', from: ['country'] },
        // 'Y' / 'N', which parseBoolean reads. `nomail` suppresses mail rather
        // than everything, so this over-suppresses slightly. That is the safe
        // direction and the only one rule 3 in the header allows.
        { to: 'do_not_contact', from: ['nomail', 'No Mail'], transforms: [{ kind: 'boolean' }] },
        { to: 'tags', from: ['donor_type', 'Donor Type'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'DonorPerfect export headers are Screen Designer labels and every client can rename them, so a heavily customized database will not match this profile and falls through to inference. The underlying field names listed here always work.',
    'Narrative, nomail_reason and the calculated giving summaries (gift_total, ytd, last_contrib_amt) are not imported. The summaries are derived from the gift export, so importing that returns them.',
  ],
};

export const DONORPERFECT_GIFTS: ConnectorProfile = {
  connector: 'donorperfect',
  exportName: 'Gift export',
  // Chosen because all three survive both dialects: "Gift Date" and `gift_date`
  // normalize to the same key. `donor_id` is what separates this from Little
  // Green Light and Raiser's Edge, whose gift exports use the same two nouns.
  signature: ['donor_id', 'gift_date', 'gift_type'],
  objects: [
    {
      object: 'gift',
      externalIdFrom: ['gift_id'],
      fields: [
        { to: 'amount', from: ['amount'], transforms: [{ kind: 'money' }] },
        // MM/DD/YYYY with no time component, per the vendor API manual. US
        // order, so no dayFirst even for a Canadian DonorPerfect site.
        { to: 'received_at', from: ['gift_date'], transforms: [{ kind: 'date' }] },
        { to: 'person_id', from: ['donor_id'] },
        { to: 'payment_method', from: ['gift_type', 'Gift Type'] },
        { to: 'fund', from: ['gl_code', 'General Ledger'] },
        { to: 'appeal', from: ['solicit_code', 'Solicitation'] },
        { to: 'currency', from: ['currency'] },
        { to: 'is_anonymous', from: ['anongift'], transforms: [{ kind: 'boolean' }] },
        {
          to: 'kind',
          from: ['record_type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                g: 'donation',
                m: 'donation',
                p: 'other',
                s: 'other',
                a: 'other',
                h: 'other',
                c: 'other',
                j: 'other',
              },
            },
          ],
          default: 'donation',
        },
      ],
    },
    { object: 'campaign', fields: [{ to: 'name', from: ['campaign', 'Campaign'] }] },
  ],
  knownGaps: [
    'A SPLIT GIFT APPEARS TWICE. record_type M carries the whole gift and each record_type G carries one designation of it, so summing the file without filtering double-counts every split gift. The main row is also the one whose gl_code, solicit_code and campaign read the literal string SEE_SPLIT.',
    'record_type S is a soft credit: money somebody else actually paid, credited here for relationship reasons. It lands as a gift with kind "other". A and H are adjustment rows and H carries a delta, which can legitimately be negative.',
    'fmv, the fair market value of goods the donor received, is the NON-deductible complement of the deductible amount. There is no negation or subtraction in the transform set, so it cannot fill deductible_amount and is preserved verbatim instead.',
    'sub_solicit_code, batch_no, reference and the thank-you letter columns are not mapped.',
  ],
};

/* ── Little Green Light ──────────────────────────────────────────────────────
 *
 * LGL lets the report author rename any column, so there is no fixed export
 * header row. What is fixed is the Data Dictionary vocabulary, which is what
 * this profile matches, with the report builder's shorter names ("Fund",
 * "Campaign", "Appeal") listed alongside. LGL is also the cleanest gift export
 * in this family: it states the deductible amount AND the deposited amount, so
 * both the receipt figure and the figure that reached the bank land as
 * themselves rather than as one number doing two jobs.
 */

export const LGL_CONSTITUENTS: ConnectorProfile = {
  connector: 'littlegreenlight',
  exportName: 'Constituent export',
  signature: ['LGL constituent ID', 'Constituent type'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['LGL constituent ID', 'External constituent ID'],
      fields: [
        { to: 'first_name', from: ['First name'] },
        { to: 'last_name', from: ['Last name'] },
        { to: 'full_name', from: ['Full Name', 'Employer/Organization'] },
        { to: 'email', from: ['Email address'] },
        { to: 'phone', from: ['Phone number'] },
        { to: 'address_line1', from: ['Address line 1', 'Street'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State/province'] },
        { to: 'address_postal', from: ['Postal/ZIP code'] },
        { to: 'address_country', from: ['Country'] },
        { to: 'birth_date', from: ['Birthday'], transforms: [{ kind: 'date' }] },
        { to: 'tags', from: ['Groups', 'Communication Tags'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'Constituent type distinguishes an organization from an individual, and this profile files both as person rows because a mapping cannot route by cell value. An organization constituent therefore arrives with its name in full_name and no organization record.',
    'Acknowledgment Preference and the deceased flag are not mapped, so nothing here suppresses outreach. Check those columns before mailing an imported list.',
    'Report exports let the author rename any column. A renamed export will not match this profile and falls through to inference.',
  ],
};

export const LGL_GIFTS: ConnectorProfile = {
  connector: 'littlegreenlight',
  exportName: 'Gift export',
  signature: ['LGL gift ID', 'Gift amount', 'Gift type'],
  objects: [
    {
      object: 'gift',
      externalIdFrom: ['LGL gift ID', 'External gift ID'],
      fields: [
        { to: 'amount', from: ['Gift amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Gift date'], transforms: [{ kind: 'date' }] },
        { to: 'deductible_amount', from: ['Deductible amount'], transforms: [{ kind: 'money' }] },
        // "Deposited amount" is what reached the bank after the processor took
        // its cut, which is exactly what net_amount describes. LGL does not
        // publish the fee itself, so fee_amount stays empty rather than being
        // derived: amount minus deposited is arithmetic this format cannot do.
        { to: 'net_amount', from: ['Deposited amount'], transforms: [{ kind: 'money' }] },
        { to: 'payment_method', from: ['Payment type'] },
        { to: 'fund', from: ['Fund name', 'Fund'] },
        { to: 'appeal', from: ['Gift appeal name', 'Appeal'] },
        { to: 'person_id', from: ['LGL constituent ID', 'External constituent ID'] },
        { to: 'is_anonymous', from: ['Gift is anonymous?'], transforms: [{ kind: 'boolean' }] },
        {
          to: 'kind',
          from: ['Gift type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                gift: 'donation',
                'in kind': 'in_kind',
                matching: 'donation',
                installment: 'donation',
                'in honor of': 'donation',
                'in memory of': 'donation',
                pledge: 'other',
                'other income': 'other',
                'soft credit': 'other',
              },
            },
          ],
          default: 'donation',
        },
      ],
    },
    { object: 'campaign', fields: [{ to: 'name', from: ['Campaign name', 'Campaign'] }] },
  ],
  knownGaps: [
    "Gift event name is LGL's fourth designation level and has no canonical home on a gift. Import the event separately if the org runs galas through LGL.",
    'Pledge rows are promises and land as gifts with kind "other"; their instalments are separate rows of type Installment. Sum both and the pledge is counted twice.',
    'Tribute names, the acknowledgment mailing template and Check/reference No. are preserved verbatim but not mapped.',
  ],
};

/* ── Neon CRM ────────────────────────────────────────────────────────────────
 *
 * Neon has FOUR designation columns where the rest of this file has three:
 * Campaign, Fund, Purpose and Source. Only two of them have a canonical home,
 * which is stated in the gaps rather than resolved by picking a favourite.
 *
 * Its payment column is called `Tender Type`, which is Neon's own word and
 * appears in no other tool in the sector, so it makes an unambiguous signature.
 */

export const NEON_ACCOUNTS: ConnectorProfile = {
  connector: 'neoncrm',
  exportName: 'Account export',
  // Neon numbers its repeating fields ("Email 1", "Phone 1"), which nothing
  // else here does.
  signature: ['Account ID', 'Email 1'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Account ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'full_name', from: ['Company Name', 'Organization Name'] },
        { to: 'email', from: ['Email 1', 'Email 2'] },
        { to: 'phone', from: ['Phone 1', 'Phone 2'] },
        { to: 'address_line1', from: ['Address Line 1'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State/Province'] },
        { to: 'address_postal', from: ['Zip Code', 'Zip'] },
        { to: 'address_country', from: ['Country'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'Neon marks an organization row with IsCompany rather than a type column, and this profile files every row as a person because a mapping cannot route by cell value. A company account therefore arrives with its name in full_name and no organization record.',
    'Neon renders the postal column as Zip Code in some surfaces and Zip in others, and both are accepted here. Nothing else about the account export is fixed: columns are chosen per export, so a narrow column set falls through to inference.',
    'Nothing fills do_not_contact. Neon keeps communication preferences outside this column set.',
  ],
};

export const NEON_DONATIONS: ConnectorProfile = {
  connector: 'neoncrm',
  exportName: 'Donation export',
  signature: ['Tender Type', 'Donation Date'],
  objects: [
    {
      object: 'gift',
      externalIdFrom: ['Donation ID'],
      fields: [
        { to: 'amount', from: ['Amount', 'Donation Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Donation Date'], transforms: [{ kind: 'date' }] },
        { to: 'person_id', from: ['Account ID'] },
        { to: 'payment_method', from: ['Tender Type'] },
        { to: 'fund', from: ['Fund'] },
        { to: 'appeal', from: ['Source'] },
        {
          // Neon's Donation Type is only donation or pledge, so the in-kind
          // case hides in Tender Type instead. See the second gap.
          to: 'kind',
          from: ['Donation Type'],
          transforms: [{ kind: 'enum', values: { donation: 'donation', pledge: 'other' } }],
          default: 'donation',
        },
      ],
    },
    { object: 'campaign', fields: [{ to: 'name', from: ['Campaign', 'Campaign Name'] }] },
  ],
  knownGaps: [
    'Purpose, the fourth Neon designation beside Campaign, Fund and Source, has no canonical equivalent and is preserved verbatim.',
    'AN IN-KIND GIFT READS AS A CASH DONATION. Neon files In-Kind as a Tender Type, not a Donation Type, so kind lands as "donation" while payment_method reads In-Kind. Filter on the tender before reporting cash received.',
    'A pledge row lands as a gift with kind "other" rather than as a pledge, because mappings run per column and cannot route a row by cell value.',
  ],
};

/* ── Kindful ─────────────────────────────────────────────────────────────────
 *
 * Kindful is now Bloomerang's, and it carries three vocabularies that do not
 * round-trip: snake_case in the API, Title Case in the import template, and a
 * third set of words again in the report export. This profile targets the
 * report export, which is what an org can actually produce.
 *
 * Its one genuinely dangerous column is `Date Created`. That is not a record
 * timestamp. Kindful's own glossary defines it as the GIFT DATE, and reading it
 * as a created-at would date every gift to whenever the row was keyed.
 */

export const KINDFUL_CONTACTS: ConnectorProfile = {
  connector: 'kindful',
  exportName: 'Contact export',
  signature: ['Member Code', 'External ID 1'],
  objects: [
    {
      object: 'person',
      // "Member Code" is the contact's Kindful id; "External ID 1" is the id it
      // was imported under from wherever it lived before. Preferring Kindful's
      // own means a re-export of the same database updates rather than forks.
      externalIdFrom: ['Member Code', 'External ID 1'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'full_name', from: ['Name', 'Formal Name'] },
        { to: 'email', from: ['Email', 'Alternate Email'] },
        { to: 'phone', from: ['Phone', 'Mobile Phone', 'Work Phone'] },
        { to: 'address_line1', from: ['Address Line 1', 'Address'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
        { to: 'address_postal', from: ['Postal Code'] },
        { to: 'address_country', from: ['Country'] },
        { to: 'birth_date', from: ['Birthday'], transforms: [{ kind: 'date' }] },
        { to: 'tags', from: ['Groups'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'Kindful states consent as four separate questions (Allow Solicitation?, Newsletter?, Marketing?, Phone Calls?) plus a Communication Preference. The canonical model carries one boolean, so none of them is mapped and all five are preserved verbatim rather than collapsed into a wrong answer.',
    'Organization? and Deceased? are exported as their own columns and are not mapped, so an organization contact arrives as a person row.',
    'Spouse fields, the giving rollups and Keyline are preserved verbatim but have no canonical home.',
  ],
};

export const KINDFUL_TRANSACTIONS: ConnectorProfile = {
  connector: 'kindful',
  exportName: 'Transaction export',
  signature: ['Activity Type', 'Tax Deductible Amount'],
  objects: [
    {
      object: 'gift',
      externalIdFrom: ['Tax Receipt ID', 'Payout ID'],
      fields: [
        { to: 'amount', from: ['Amount'], transforms: [{ kind: 'money' }] },
        // Kindful's glossary defines "Date Created" as the gift date. It is not
        // a created-at, and reading it as one would date the gift to the day
        // somebody keyed it.
        { to: 'received_at', from: ['Date Created'], transforms: [{ kind: 'date' }] },
        { to: 'person_id', from: ['Member Code', 'External ID 1'] },
        {
          to: 'deductible_amount',
          from: ['Tax Deductible Amount'],
          transforms: [{ kind: 'money' }],
        },
        { to: 'payment_method', from: ['Transaction Type', 'Card Type'] },
        // Kindful's own framing: the campaign is where the money came FROM and
        // the fund is where it goes TO. That makes Fund Name the designation
        // and the campaign an entity, which is why the campaign is emitted as
        // its own record below. NOTHING fills `appeal`: Kindful has no
        // solicitation concept distinct from the campaign, and Cause is a
        // fourth designation rather than an ask. See the last gap.
        { to: 'fund', from: ['Fund Name'] },
        { to: 'currency', from: ['Source Currency'] },
        // Deliberately a constant. Activity Type is a real column but Kindful
        // does not publish its values, and guessing an enum for a field that
        // drives revenue reporting is the thing this whole file avoids.
        { to: 'kind', from: [], default: 'donation' },
      ],
    },
    { object: 'campaign', fields: [{ to: 'name', from: ['Campaign', 'Campaign Name'] }] },
  ],
  knownGaps: [
    'EVERY ROW IS TYPED AS A DONATION. Kindful marks a pledge instalment with a Pledge Payment? boolean and a split with Split Parent?, neither of which can select a canonical kind, and it does not publish the values of its Activity Type column. Both booleans ride along verbatim so the distinction is not lost, but nothing here separates a pledge from a gift automatically.',
    'Kindful has no fee and no net amount anywhere in the product. It instructs orgs to calculate processor fees by hand from the transaction type, so fee_amount and net_amount stay empty rather than being derived.',
    'Kindful does not publish whether the campaign export column is Campaign or Campaign Name, so both spellings are accepted and one of them is doing nothing.',
    'Cause and Designation are the third and fourth Kindful designations beside Campaign and Fund. Neither is a solicitation, so neither fills appeal, and both are preserved verbatim rather than crowded into a field that means something else.',
  ],
};

export const CRM_PROFILES: readonly ConnectorProfile[] = [
  BLOOMERANG_CONSTITUENTS,
  BLOOMERANG_TRANSACTIONS,
  DONORPERFECT_DONORS,
  DONORPERFECT_GIFTS,
  LGL_CONSTITUENTS,
  LGL_GIFTS,
  NEON_ACCOUNTS,
  NEON_DONATIONS,
  KINDFUL_CONTACTS,
  KINDFUL_TRANSACTIONS,
  ...CRM_PLATFORM_PROFILES,
];
