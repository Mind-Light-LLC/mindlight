import type { ConnectorProfile } from '../profile.ts';

/**
 * Two suites where the CRM is not the product's centre of gravity: Aplos and
 * Planning Center.
 *
 * Both are filed as `crm` in the catalog and neither is a donor CRM in the sense
 * `crm.ts` means. Aplos is fund accounting that also records contributions.
 * Planning Center is a church operations suite whose directory happens to hold
 * everyone the church knows. Writing them as if they were Bloomerang is how a
 * congregation of 1,400 arrives in the workspace as 1,400 donors.
 *
 * ── Aplos owns Keela, and their exports have nothing in common ───────────────
 *
 * This mattered enough to check before writing a line. Aplos acquired Keela in
 * June 2024, alongside Raisely, and the Keela catalog row still carries "aplos"
 * in its alias. So the reasonable expectation was that an Aplos contribution
 * file would look like the Keela one in `crm-more-midmarket.ts` and should reuse
 * its vocabulary rather than invent a second one for the same company.
 *
 * It does not, and the difference is structural rather than cosmetic. Keela's
 * import schema is a donor record: "Origin ID", "Name - Last Name", "Total
 * Amount of Gift", "Impact Area", "Source", with a hyphen-prefixed naming
 * convention nothing else in the sector shares, and three country variants
 * because receipting law differs. Aplos's contribution file is a POSTING: four
 * required columns, Date, Contact, Purpose and Amount, plus an optional NTD
 * Amount. There is no id, no appeal, no campaign and no address, because Aplos
 * is reaching the general ledger and Keela is reaching a donor record.
 *
 * The products were still sold and documented separately at the time of writing,
 * so this is two schemas under one owner rather than one schema with two names.
 * Do not merge them. What DOES carry across, and is the reason reading Keela
 * first was worth it, is the non-deductible convention: Keela's "Amount of
 * Advantage" and Aplos's "NTD Amount" are the same idea, the complement of the
 * receiptable amount, and both are left in the residue for the same reason.
 * There is no subtraction in the transform set, and inventing one to fill
 * `deductible_amount` would put a derived number where a stated one belongs.
 *
 * ── What was relied on ───────────────────────────────────────────────────────
 *
 * Aplos: the published donation import article, which states the required fields
 * as Date, Contact, Purpose and Amount and NTD Amount as optional, and the
 * contact matching behaviour quoted in the second gap.
 *
 * Planning Center: the published People CSV import field list, which names the
 * columns verbatim and states that a header must be spelled the same as the
 * default field, that first and last name are required on every import, and that
 * the id column must be named remote_id.
 */

/* ── Aplos ────────────────────────────────────────────────────────────────── */

export const APLOS_CONTRIBUTIONS: ConnectorProfile = {
  connector: 'aplos',
  exportName: 'Contribution import',
  // Purpose is the Aplos-ism. Neon also has a Purpose column but no Contact,
  // and no other profile in the repo carries Contact and Purpose together.
  signature: ['Contact', 'Purpose', 'Amount'],
  objects: [
    {
      object: 'person',
      // A NAME as the identity, which is unusual and is Aplos's own model, not
      // a shortcut taken here. See the second gap.
      externalIdFrom: ['Contact'],
      fields: [
        { to: 'full_name', from: ['Contact'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      fields: [
        { to: 'amount', from: ['Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Date'], transforms: [{ kind: 'date' }] },
        // The join is the same string the person is keyed on, which is what
        // makes the two records one donor rather than two.
        { to: 'person_id', from: ['Contact'] },
        // Purpose is where the money is designated, which is what `fund` means.
        // It is not an appeal: Aplos has no solicitation concept here at all.
        { to: 'fund', from: ['Purpose'] },
        { to: 'kind', from: [], default: 'donation' },
      ],
    },
  ],
  knownGaps: [
    'NTD Amount is the non tax deductible half of the gift, which is the complement of the receiptable amount rather than the amount itself. There is no subtraction in the transform set, so it cannot fill deductible_amount and is preserved verbatim. This is the same treatment Keela gets for Amount of Advantage, and for the same reason.',
    'THE DONOR IS A NAME, NOT AN ID. Aplos matches a contribution to a contact by exact name and creates a new contact when the name does not match, so this file carries no stable donor key and the person record is keyed on the name too. Two donors called J. Rivera collapse into one, and correcting a spelling produces a second person on the next import.',
    'This is the contribution IMPORT template, which Aplos publishes. The donation report you get OUT of Aplos, under Donation Reports, is a different file whose header row is not published, so an Aplos export falls through to header inference rather than claiming this profile.',
    'No campaign and no appeal are imported, because the file has neither. Aplos designates a contribution to a Purpose and stops there.',
    'The accounting fund is not on this file. In Aplos the fund lives on the register and the chart of accounts, which are separate exports, so a restricted gift arrives with its purpose and without its restriction.',
    'Nothing states the payment method, so a cash gift and a stock transfer are indistinguishable after import.',
  ],
};

/* ── Planning Center ──────────────────────────────────────────────────────── */

export const PLANNINGCENTER_PEOPLE: ConnectorProfile = {
  connector: 'planningcenter',
  exportName: 'People CSV import',
  // "Home Address Street Line 1" is spelled that way nowhere else in the
  // sector, and Household ID plus a typed phone column pins it to People
  // rather than to any list that merely happens to carry addresses.
  signature: ['Household ID', 'Home Address Street Line 1', 'Mobile Phone Number'],
  objects: [
    {
      object: 'person',
      // Planning Center requires this exact spelling, lowercase with an
      // underscore, and it is the only id the file carries.
      externalIdFrom: ['remote_id'],
      fields: [
        { to: 'first_name', from: ['First Name', 'Given Name'] },
        { to: 'last_name', from: ['Last Name'] },
        // Three typed email columns, and only the first present one wins. The
        // rest stay in the residue rather than overwriting it.
        { to: 'email', from: ['Home Email', 'Work Email', 'Other Email'] },
        {
          to: 'phone',
          from: ['Mobile Phone Number', 'Home Phone Number', 'Work Phone Number'],
        },
        { to: 'address_line1', from: ['Home Address Street Line 1'] },
        { to: 'address_city', from: ['Home Address City'] },
        { to: 'address_state', from: ['Home Address State'] },
        { to: 'address_postal', from: ['Home Address Zip Code'] },
        { to: 'address_country', from: ['Home Address Country Code'] },
        { to: 'birth_date', from: ['Birthdate'], transforms: [{ kind: 'date' }] },
        { to: 'household_id', from: ['Household ID'] },
        // Congregants, not donors. A church directory is mostly people who have
        // never given, and defaulting them to donor overstates the donor count
        // on day one of the migration. Same reasoning as Wild Apricot.
        { to: 'roles', from: [], default: 'member' },
      ],
    },
  ],
  knownGaps: [
    'GIVING IS NOT IN THIS FILE AND NO GIFT IS BUILT FROM PLANNING CENTER. This profile reads the People directory. Planning Center Giving is a separate product, and the header row of its donation export is not published anywhere, so a giving file falls through to header inference and keeps its columns rather than being claimed by a mapping written from screen labels.',
    'EVERY PERSON LANDS AS A MEMBER, including a visitor and a regular attender. Planning Center states that in a Membership column whose values each church configures for itself, so no fixed mapping can turn it into a canonical role. The column is preserved verbatim so the distinction survives the import.',
    'Status, Campus, Grade, School Name and Marital Status are what a church actually runs on and the canonical model has no object for them. All five ride along verbatim.',
    'This is written from the field names Planning Center publishes for a People CSV import, which it states match the default fields. A list export built with a different column selection is a different file and falls through to inference.',
    'Only the home address, and one email and one phone, are read. Work and other addresses, and the second and third emails and phones, are preserved verbatim rather than competing for the primary field.',
    'Background check columns are not imported. They are sensitive personnel records with no canonical home, and they survive only in the residue, so review the file before importing if your church fills them.',
    'Without remote_id the importer keys a person by a hash of the mapped values, so correcting a spelling creates a second person on the next import. Planning Center requires that exact column name, in lowercase with an underscore.',
  ],
};

export const CRM_SUITE_PROFILES: readonly ConnectorProfile[] = [
  APLOS_CONTRIBUTIONS,
  PLANNINGCENTER_PEOPLE,
];
