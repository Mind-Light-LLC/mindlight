import type { ConnectorProfile } from '../profile.ts';

/**
 * Mid-market CRM exports: Virtuous, Keela, EveryAction / Bonterra, Wild Apricot.
 *
 * Split out of `crm-more.ts` on 2026-08-20, when a repo-wide prettier pass
 * expanded that file past the 400-line cap. The seam is the one the product
 * already draws: Salesforce NPSP and Blackbaud Raiser's Edge are what an
 * enterprise development shop runs, and these four are what the $3M-$15M
 * operators in the ICP actually run. Keela in particular is a named inbound
 * path rather than a hypothetical.
 *
 * Every vendor block here is self-contained; the file shares nothing with its
 * sibling but the `ConnectorProfile` type.
 */

/* ── Virtuous ────────────────────────────────────────────────────────────────
 *
 * Virtuous is the one tool here that did not borrow Blackbaud's vocabulary, and
 * the difference is structural rather than cosmetic. Money is designated to a
 * PROJECT, and the campaign is not stated on the gift at all: a gift carries a
 * Segment, the segment belongs to a campaign communication, and the campaign is
 * derived from that chain. So this is the one gift profile in either file with
 * no `campaign` object, because inventing one from a column Virtuous does not
 * put on the gift would be a fabrication with a plausible name.
 */

export const VIRTUOUS_CONTACTS: ConnectorProfile = {
  connector: 'virtuous',
  exportName: 'Contact import template',
  signature: ['Contact Type', 'Contact Name', 'Email Address'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['ContactId', 'Contact ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'full_name', from: ['Contact Name'] },
        // Virtuous treats the email as the primary unique identifier for a
        // contact, which is why it is required where other tools make it
        // optional.
        { to: 'email', from: ['Email Address'] },
        { to: 'address_line1', from: ['Address Line 1', 'address1'] },
        { to: 'address_city', from: ['City', 'city'] },
        { to: 'address_state', from: ['State', 'state'] },
        { to: 'address_postal', from: ['Postal', 'Postal Code', 'postal'] },
        { to: 'address_country', from: ['Country', 'country'] },
        { to: 'tags', from: ['Tags'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'Contact Type is Household, Organization or Foundation, and all three land as person rows because a mapping cannot route by cell value. An Organization or Foundation therefore arrives with its name in full_name and no organization record beside it.',
    'Virtuous publishes the name, type and email columns of this template but not its address columns, so the address mappings above are best effort and an unusual spelling falls through to the residue rather than to the wrong field.',
    'The secondary contact on a household (Secondary First Name, Secondary Last Name) is not imported as its own person, so a spouse arrives as a column on the primary rather than as a second record.',
  ],
};

export const VIRTUOUS_GIFTS: ConnectorProfile = {
  connector: 'virtuous',
  exportName: 'Gift import template',
  signature: ['Transaction Source', 'Gift Amount', 'Project'],
  objects: [
    {
      object: 'gift',
      // Virtuous keys a gift on the source system plus that system's id, which
      // is the same identity spine the canonical model uses. Transaction ID
      // alone is only unique within a source.
      externalIdFrom: ['GiftId', 'Transaction ID', 'Transaction Id'],
      fields: [
        { to: 'amount', from: ['Gift Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Gift Date'], transforms: [{ kind: 'date' }] },
        { to: 'person_id', from: ['ContactId', 'Contact ID'] },
        { to: 'currency', from: ['Currency'] },
        // Project is where the money GOES, which is what `fund` describes.
        { to: 'fund', from: ['Project'] },
        // Segment is where the money CAME FROM, which is what `appeal`
        // describes. Virtuous names it three different ways across its own
        // documentation, so all three are accepted.
        { to: 'appeal', from: ['Segment', 'Marketing Segment', 'Segment Code'] },
        {
          // Only the five values every Virtuous source agrees on are mapped.
          // Their in-kind spelling is "Noncash", not "In-Kind", and their
          // electronic-transfer value is EFT; "ACH" appears nowhere in
          // Virtuous and is not listed here for that reason.
          to: 'kind',
          from: ['Gift Type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                cash: 'donation',
                check: 'donation',
                credit: 'donation',
                stock: 'donation',
                eft: 'donation',
                noncash: 'in_kind',
                'non-cash': 'in_kind',
                'reversing transaction': 'other',
                other: 'other',
              },
            },
          ],
          default: 'donation',
        },
      ],
    },
  ],
  knownGaps: [
    'NO CAMPAIGN IS IMPORTED, on purpose. In Virtuous a gift is tied to a campaign through its segment rather than by a campaign column, so there is nothing on this file to build a campaign record from. Import the segment structure separately if campaign reporting matters.',
    'Media Outlet, Premium Code and the recurring-gift block that occupies the far right of the template are preserved verbatim but not mapped.',
    'The non-tax-deductible amount is entered on the gift form rather than published as a template column, so nothing fills deductible_amount here.',
  ],
};

/* ── Keela ───────────────────────────────────────────────────────────────────
 *
 * The Canadian one, and the only tool in either file whose donation schema
 * changes by country: Keela publishes three different accepted-field tables
 * (Canada, United States, Australia and New Zealand) because receipting law
 * differs. This profile targets the shared spine plus the Canadian columns,
 * and the US variants are listed alongside where they differ.
 *
 * The date trap is worth stating plainly, because it is the opposite of what a
 * Canadian file leads you to expect: Keela explicitly REJECTS DD/MM/YYYY. So
 * `dayFirst` is deliberately not set here, and 01/02/2024 is 2 January.
 */

export const KEELA_CONTACTS: ConnectorProfile = {
  connector: 'keela',
  exportName: 'Contact import',
  // The "Name - " and "Primary Address - " prefixes, spaces around the hyphen,
  // are a Keela convention nothing else in the sector shares.
  signature: ['Origin ID', 'Name - Last Name'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Origin ID'],
      fields: [
        { to: 'first_name', from: ['Name - First Name'] },
        { to: 'last_name', from: ['Name - Last Name'] },
        { to: 'full_name', from: ['Name - Full Name', 'Company - Name'] },
        { to: 'email', from: ['Email', 'Email - Home', 'Email - Work'] },
        { to: 'phone', from: ['Phone', 'Mobile Phone', 'Phone - Home'] },
        { to: 'address_line1', from: ['Primary Address - Address Line 1'] },
        { to: 'address_city', from: ['Primary Address - City'] },
        { to: 'address_state', from: ['Primary Address - State/Province'] },
        { to: 'address_postal', from: ['Primary Address - Postal/Zip'] },
        { to: 'address_country', from: ['Primary Address - Country'] },
        { to: 'birth_date', from: ['Birth Date'], transforms: [{ kind: 'date' }] },
        { to: 'tags', from: ['Tags'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'Email Subscription Status and Solicitation are not mapped. Keela states them as multi-value statuses rather than a flag, and the canonical model carries one boolean, so collapsing them would either over-suppress or under-suppress. Both are preserved verbatim.',
    'Keela allows only one address block per contact in its import schema, so there is no separate mailing address to lose or to carry.',
  ],
};

export const KEELA_DONATIONS: ConnectorProfile = {
  connector: 'keela',
  exportName: 'Donation import',
  signature: ['Total Amount of Gift', 'Date of Gift'],
  objects: [
    {
      object: 'gift',
      // Keela describes Transaction ID as "your receipt number or internal
      // reference number", so it is the source-system id in the sense the
      // identity spine means, even though the name suggests a processor id.
      externalIdFrom: ['Transaction ID'],
      fields: [
        { to: 'amount', from: ['Total Amount of Gift'], transforms: [{ kind: 'money' }] },
        // No dayFirst, despite this being a Canadian product. See the note above.
        { to: 'received_at', from: ['Date of Gift'], transforms: [{ kind: 'date' }] },
        { to: 'person_id', from: ['Origin ID'] },
        { to: 'payment_method', from: ['Payment Method'] },
        // Keela has no Fund. Impact Area is the functional equivalent, and
        // Source is the solicitation, which is what `appeal` means.
        { to: 'fund', from: ['Impact Area'] },
        { to: 'appeal', from: ['Source'] },
        { to: 'currency', from: ['Foreign Exchange Original Currency'] },
        {
          // Keela's own words, and they differ by country: Canada offers
          // Money, In-kind and Securities; the United States splits in-kind
          // into goods or services and vehicles.
          to: 'kind',
          from: ['Gift Type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                money: 'donation',
                securities: 'donation',
                'in-kind': 'in_kind',
                'in-kind: goods or services': 'in_kind',
                vehicle: 'in_kind',
                property: 'in_kind',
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
    'Amount of Advantage is the value the donor received back, which is the NON-deductible complement of the receiptable amount. As with DonorPerfect there is no subtraction in the transform set, so it cannot fill deductible_amount and is preserved verbatim. Keela derives the eligible amount at receipting time rather than storing it.',
    'Receipt Status, Delivery Status and Receipt Serial are not mapped. Receipting is a legal act in Canada and the receipt lives in Keela, which stays the system of record for it.',
    'Keela keeps Donations and Revenues as separate record types with different columns (Receipt Status against Receipted Status, Dedication Type against Dedicated). This profile matches the Donation schema; a Revenue export will not claim it.',
    'Keywords, the fourth designation beside Impact Area, Campaign and Source, has no canonical home.',
  ],
};

/* ── EveryAction / Bonterra ──────────────────────────────────────────────────
 *
 * The connector key is `salsa` and the display name is two companies, which is
 * the honest shape of what Bonterra sells: EveryAction, NGP VAN and Salsa Labs
 * merged, and which columns an org's export carries depends on which door they
 * came in through. Their person id is VANID, and it is written four different
 * ways across EveryAction's own documentation (VANID, VanID, VAN ID, Voter
 * File VANID). `normalizeHeader` collapses the first three to one key at no
 * cost; the fourth is listed separately because it is a different string.
 *
 * The trap here is that EveryAction has TWO fund-shaped columns and they are
 * not the same thing. Designation is the donor-facing restriction. General
 * Ledger Fund is the accounting fund. Only one canonical `fund` exists, so
 * Designation wins and the accounting fund is preserved verbatim.
 */

export const EVERYACTION_CONTACTS: ConnectorProfile = {
  connector: 'salsa',
  exportName: 'Contact export',
  signature: ['VANID', 'Preferred Email'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['VANID', 'Voter File VANID', 'MyCampaign VANID'],
      fields: [
        { to: 'first_name', from: ['First Name', 'FirstName'] },
        { to: 'last_name', from: ['Last Name', 'LastName'] },
        { to: 'email', from: ['Preferred Email', 'Personal Email', 'Email', 'Work Email'] },
        { to: 'phone', from: ['Phone', 'Cell Phone', 'Home Phone'] },
        { to: 'address_line1', from: ['Address Line 1'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
        { to: 'address_postal', from: ['Zip Code', 'Zip5'] },
        { to: 'address_country', from: ['Country'] },
        // The column states the negative, which is the only polarity that may
        // fill this field. See rule 3 in `crm.ts`.
        { to: 'do_not_contact', from: ['Do Not Email'], transforms: [{ kind: 'boolean' }] },
        { to: 'tags', from: ['Activist Code', 'Tags'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'There is no single EveryAction contact export. The columns depend on which named export format the org picked (Standard Text, Householded Mailing List, Notes List, Email Type List, Tags List), so a file built from a different format falls through to inference.',
    'Survey responses, activist codes and district fields come out as dynamically named columns (ActivistCode_1234, SurveyQuestion_5678) that cannot be profiled by name and are preserved verbatim.',
    'The voter file half of VAN and the MyCampaign half carry different id columns for the same human. If both are in the file, this profile takes the plain VANID first.',
  ],
};

export const EVERYACTION_CONTRIBUTIONS: ConnectorProfile = {
  connector: 'salsa',
  exportName: 'Contribution export',
  signature: ['Date Received', 'Source Code'],
  objects: [
    {
      object: 'gift',
      externalIdFrom: ['Contribution ID', 'Online Reference Number'],
      fields: [
        { to: 'amount', from: ['Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Date Received'], transforms: [{ kind: 'date' }] },
        { to: 'person_id', from: ['VANID', 'VAN ID'] },
        { to: 'payment_method', from: ['Payment Method'] },
        // Designation is the restriction the donor gave under. General Ledger
        // Fund is the accounting bucket it posts to. They are genuinely
        // different columns in EveryAction and collapsing them would misstate
        // restricted revenue, so only the first fills `fund`.
        { to: 'fund', from: ['Designation'] },
        { to: 'appeal', from: ['Source Code', 'Extended Source Code'] },
        { to: 'deductible_amount', from: ['Fair Market Value'], transforms: [{ kind: 'money' }] },
        { to: 'kind', from: [], default: 'donation' },
      ],
    },
  ],
  knownGaps: [
    'General Ledger Fund and Cost Center are the accounting side of the same gift and are preserved verbatim rather than competing with Designation for the fund field.',
    'A pledge is a separate concept in EveryAction with its own Amount Pledged and Pledge Date columns. This profile reads Amount and Date Received, so a row that is only a pledge lands with an empty amount and is rejected with the reason stated rather than counted at nothing.',
    'EveryAction has no fee column. Covered costs and the processed amount exist in the API and not in the export, so fee_amount and net_amount stay empty.',
    'All attributions on a contribution collapse into one Attributions column in the export, so a gift split across several attributions cannot be broken out here.',
    'Advocacy actions, which are the reason many orgs are on this product, are a different export entirely and are not covered by this profile.',
  ],
};

/* ── Wild Apricot ────────────────────────────────────────────────────────────
 *
 * Not a donor CRM. Wild Apricot is association management, and its organizing
 * noun is the membership term rather than the gift, which is why the export
 * below carries Membership level, Member since and Renewal due where the rest
 * of this family carries funds and appeals.
 *
 * It is also the ONLY tool in either file whose consent column states the
 * POSITIVE. "Subscribed to emails" means the person may be emailed, which is
 * exactly `consent_email`, so it maps straight across. Every other tool here
 * states suppression and fills `do_not_contact` instead. See rule 3 in
 * `crm.ts`: the reason the two never cross is that there is no negation
 * transform, deliberately.
 *
 * There is NO payment or donation profile here. Wild Apricot publishes the
 * on-screen column names of its payments and donations lists but not the header
 * row of the CSV those screens export, and a profile written from screen labels
 * would be a guess wearing an authored profile's clothes. One real export file
 * settles it.
 */

export const WILDAPRICOT_CONTACTS: ConnectorProfile = {
  connector: 'wildapricot',
  exportName: 'Contact and member export',
  signature: ['User ID', 'Membership level', 'Renewal due'],
  objects: [
    {
      object: 'person',
      // "Member ID" is a real Wild Apricot system field but is NOT in the
      // export picker, so User ID is the only id this file actually carries.
      externalIdFrom: ['User ID'],
      fields: [
        { to: 'first_name', from: ['First name'] },
        { to: 'last_name', from: ['Last name'] },
        // Sentence case throughout, and it is "Email" rather than the "e-Mail"
        // that older Wild Apricot documentation is often quoted for.
        { to: 'email', from: ['Email'] },
        { to: 'phone', from: ['Phone'] },
        { to: 'consent_email', from: ['Subscribed to emails'], transforms: [{ kind: 'boolean' }] },
        { to: 'tags', from: ['Group participation'] },
        // Membership status, not donor status. Wild Apricot orgs have members
        // who have never given, and filing them as donors would overstate the
        // donor count on day one of the migration.
        { to: 'roles', from: [], default: 'member' },
      ],
    },
  ],
  knownGaps: [
    'THE MEMBERSHIP TERM IS NOT IMPORTED. Membership level, Membership status, Member since and Renewal due are the heart of this product and the canonical model has no membership object to hold them, so all four are preserved verbatim in the residue. A gift with kind "membership" is the nearest the model comes, and it needs the payment export to build.',
    'No payment, invoice or donation profile exists for Wild Apricot. The header row of those exports is not published anywhere, and writing one from the on-screen column names would be a guess presented as an authored mapping.',
    'The standard export carries no address columns at all. Wild Apricot orgs keep addresses in account-defined custom fields, which are per-org and cannot be profiled, so they arrive in the residue under whatever the org named them.',
    'Balance and Total donated are rollups Wild Apricot computes rather than facts about the person, and they have no canonical home.',
  ],
};
