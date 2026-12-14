import type { ConnectorProfile } from '../profile.ts';

/**
 * The second pair of email marketing exports: Brevo and MailerLite.
 *
 * Cell C2.4 of `docs/product/CONNECTOR_PROGRAM.md` (ledger T225). Sibling of
 * `funding-marketing.ts`, which holds Mailchimp and Constant Contact, and named
 * the way `crm-more.ts` is named for the same reason: the seam is the file size
 * cap, not a difference in kind.
 *
 * ── What is different about these two, and it is not cosmetic ────────────────
 *
 * Mailchimp and Constant Contact publish their export columns. Brevo and
 * MailerLite publish their FIELD VOCABULARY and not their export header row.
 * Nothing on either vendor's help centre states what the first line of the file
 * says. So both profiles below are built from the documented built-in field
 * names, and both refuse to guess at the one column that would matter most.
 *
 * The refusal is the same in both cases and it is deliberate. THE
 * SUBSCRIPTION STATUS COLUMN IS THE ONE THAT DECIDES WHETHER WE MAY EMAIL
 * SOMEBODY. Getting it wrong does not produce a bad report, it produces mail to
 * a person who opted out. Neither vendor documents the header, so neither
 * profile invents one, and `consent_email` is left to fill only from a column
 * whose name and values are both documented. A field whose header is absent is
 * dropped from the plan rather than defaulted, so an export with no status
 * column yields contacts with NO consent recorded, which is the safe reading.
 *
 * ── Why the header normalizer does more work here than usual ─────────────────
 *
 * `normalizeHeader` lowercases and drops punctuation, which quietly dissolves
 * two real vendor inconsistencies. MailerLite's zip field is `zip` in the
 * Classic API and `z_i_p` in the current one; both collapse to `zip`. Its
 * surname is "Last name" in the interface and `last_name` in the API; both
 * collapse to `lastname`. Brevo's `DOUBLE_OPT-IN` mixes an underscore and a
 * hyphen in one name, which no hand-written matcher would get right and the
 * normalizer does not care about. So these profiles list one spelling each and
 * cover the rest by construction, rather than listing four variants and
 * implying the extra ones were verified.
 */

/* ── Brevo ───────────────────────────────────────────────────────────────────
 *
 * Relied on, for the built-in attributes, help.brevo.com/hc/en-us/articles
 * /10582214160274 ("About contact attributes"), which lists the ones Brevo
 * creates itself and does not let you delete, verbatim and in upper case:
 *
 *   CONTACT_ID, EMAIL, LASTNAME, FIRSTNAME, SMS, WHATSAPP, LANDLINE_NUMBER,
 *   OPT_IN, DOUBLE_OPT-IN, CONTACT_TIMEZONE, EXT_ID, JOB_TITLE, LINKEDIN
 *
 * and help.brevo.com/hc/en-us/articles/208729849 ("Create a file to import your
 * contacts"), which states that at least one of EMAIL, SMS, WHATSAPP,
 * LANDLINE_NUMBER or EXT_ID is required to create a contact.
 *
 * The export dialog is documented at help.brevo.com/hc/en-us/articles
 * /5310065850642 ("Export your contacts from Brevo"): the operator picks
 * attributes, may add List ID under System data, and may add subscription
 * status under Subscriptions. EMAIL, LAST CHANGED and CREATION DATE are
 * selected by default. Those three are the dialog's CHECKBOX LABELS. Whether
 * the file's header says "LAST CHANGED" or the API's `MODIFIED_TIME` is stated
 * nowhere, so both are listed below and neither is claimed as verified.
 *
 * Custom attributes are upper case by convention too
 * (developers.brevo.com/docs/synchronise-contact-lists), so casing cannot tell
 * a built-in from a custom one. Only the list above can.
 */

export const BREVO_CONTACTS: ConnectorProfile = {
  connector: 'brevo',
  exportName: 'Contacts export',
  // SMS is the Brevo tell. It is a built-in attribute holding a mobile number,
  // and no CRM or marketing export in this directory heads a phone column with
  // that word. On its own it would be thin, so it signs alongside the three
  // attributes every Brevo contact list carries.
  signature: ['EMAIL', 'FIRSTNAME', 'LASTNAME', 'SMS'],
  objects: [
    {
      object: 'person',
      // CONTACT_ID is Brevo's own key. EXT_ID is the id the org brought with
      // them from wherever the contact came from, which is second best but
      // still stable across a re-export.
      externalIdFrom: ['CONTACT_ID', 'EXT_ID'],
      fields: [
        { to: 'first_name', from: ['FIRSTNAME'] },
        { to: 'last_name', from: ['LASTNAME'] },
        { to: 'email', from: ['EMAIL'] },
        // Three separate number attributes, one canonical phone. SMS first
        // because it is the one Brevo markets to; the other two survive
        // verbatim rather than overwriting it.
        { to: 'phone', from: ['SMS', 'WHATSAPP', 'LANDLINE_NUMBER'] },
        {
          to: 'source_updated_at',
          from: ['MODIFIED_TIME', 'LAST CHANGED'],
          transforms: [{ kind: 'date' }],
        },
      ],
    },
  ],
  knownGaps: [
    'CONSENT IS NOT IMPORTED. Brevo can add subscription status to an export, and documents neither the column name nor the values it holds. OPT_IN and DOUBLE_OPT-IN are real built-in attributes whose stored values are equally undocumented. Mapping any of them would be a guess about whether a person may be emailed, so a Brevo import records no consent at all and the status column rides through verbatim.',
    'Brevo says blocklisted in the product and blacklisted in the API, for the same idea. Neither spelling is documented as an export header, so neither fills do_not_contact.',
    'A Brevo contact is a subscriber, not a donor, so no role is assigned. The canonical role set has no value for subscriber and defaulting to donor would put strangers in the donor list.',
    'List membership is not mapped. The export can carry List ID under System data, and one id is not the same fact as which lists a person may be mailed on, so it stays verbatim.',
    'No engagement is produced. Brevo has no documented opt-in timestamp column of the kind Mailchimp exports, and the creation date is when the row was added rather than when the person consented.',
    'CONTACT_TIMEZONE, JOB_TITLE and LINKEDIN are built-in Brevo attributes with no canonical home, and every custom attribute the org defined is residue by definition.',
    'Campaign statistics and SMS logs are separate Brevo exports with no documented columns at all, so they are not profiled and fall through to inference.',
  ],
};

/* ── MailerLite ──────────────────────────────────────────────────────────────
 *
 * Relied on, for the built-in fields, mailerlite.com/help/how-to-create-and-use
 * -custom-fields, verbatim: "There are nine default fields that exist in
 * MailerLite when you create an account: Name, Last name, Email, Phone,
 * Company, Country, State, City, and Zip." Everything else is a custom field
 * the org made.
 *
 * Note what that list does NOT contain: a first name. MailerLite's given-name
 * field is called `Name`, and it sits beside `Last name`. So a MailerLite
 * `Name` column is a FIRST name, not a full one, and reading it as a full name
 * would produce a contact called "Maria Maria Rivera" on the first merge.
 *
 * Subscriber statuses are documented, with values, at
 * developers.mailerlite.com/docs/subscribers.html: active, unsubscribed,
 * unconfirmed, bounced, junk. mailerlite.com/help/subscriber-statuses-explained
 * shows the interface names those five carry, and the mismatch worth knowing
 * is that the category shown as "Spam complaints" is stored as `junk`.
 *
 * What is NOT documented is whether status is a column in the export at all.
 * mailerlite.com/help/how-to-export-subscribers describes it only as a filter:
 * the operator chooses which population to export. That is the reason the
 * consent mapping below is written to fill from a status column when one
 * exists and to record nothing when one does not. An export of unsubscribed
 * people that arrived with consent defaulted to true would be the worst
 * possible outcome of this whole cell.
 */

export const MAILERLITE_SUBSCRIBERS: ConnectorProfile = {
  connector: 'mailerlite',
  exportName: 'Subscribers export',
  // A file carrying both `Name` and `Last name` is using Name as a first name,
  // which is MailerLite's shape and almost nothing else's. Zip is the fourth
  // because it is a built-in field, and `zip` and `z_i_p` normalize to the
  // same key, so this one entry covers both API generations.
  signature: ['Email', 'Name', 'Last name', 'Zip'],
  objects: [
    {
      object: 'person',
      // MailerLite's subscriber id exists in the API and is not documented as
      // an export column, so the email is the only stable identifier the file
      // is known to carry.
      externalIdFrom: ['Email'],
      fields: [
        // Name is the given name here. See the note above.
        { to: 'first_name', from: ['Name'] },
        // "Last name" in the interface, `last_name` in both APIs, one key
        // after normalization.
        { to: 'last_name', from: ['Last name'] },
        { to: 'email', from: ['Email'] },
        { to: 'phone', from: ['Phone'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
        // `zip` in Classic, `z_i_p` in the current API, "Zip" in the interface.
        { to: 'address_postal', from: ['Zip'] },
        { to: 'address_country', from: ['Country'] },
        {
          // The five values are documented; the column name is not. So this
          // fills from Status when a column called that is present and from
          // nothing otherwise, and an unrecognised value leaves consent empty
          // rather than assuming it. Classic names the field `type` in the
          // API, and a column headed Type is far too generic to claim here.
          to: 'consent_email',
          from: ['Status', 'Subscriber status'],
          transforms: [
            {
              kind: 'enum',
              values: {
                active: 'true',
                unsubscribed: 'false',
                unconfirmed: 'false',
                bounced: 'false',
                junk: 'false',
              },
            },
            { kind: 'boolean' },
          ],
        },
      ],
    },
  ],
  knownGaps: [
    'THE EXPORT HAS NO FIXED SHAPE. MailerLite exports whatever columns are visible in the subscriber table at the time, chosen through Set columns, so two exports from one account can carry different columns. A file with the signature columns switched off falls through to inference rather than being read wrongly.',
    'CONSENT IS ONLY RECORDED WHEN THE FILE SAYS SO. MailerLite documents subscriber status as a filter on the export rather than a column in it, so an export may carry no status at all. When it does not, consent is left empty on every contact instead of assumed, and the operator has to say which population the file was.',
    'The status called Spam complaints in the interface is stored as junk. Both read as no consent here, and the difference between a bounce, an unsubscribe and a spam complaint is not preserved on the person.',
    'Company is not mapped. The canonical person carries an organization reference rather than an employer name, and the export has no organization id to point it at, so the company name stays verbatim.',
    'A MailerLite subscriber is a subscriber, so no role is assigned, for the same reason as Brevo and Mailchimp.',
    'Groups, signup source, signup date, campaign and automation activity are all toggleable column groups whose header spelling MailerLite does not publish. None of them is mapped, and all of them survive verbatim when the operator turned them on.',
    'Campaign reports are a separate export with no documented columns, so they are not profiled.',
  ],
};

export const MARKETING_MORE_PROFILES: readonly ConnectorProfile[] = [
  BREVO_CONTACTS,
  MAILERLITE_SUBSCRIBERS,
];
