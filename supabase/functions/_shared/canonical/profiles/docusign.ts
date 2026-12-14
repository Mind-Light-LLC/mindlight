import type { ConnectorProfile, Transform } from '../profile.ts';

/**
 * DocuSign eSignature standard reports: who the organization sent a document
 * to, and when it went out.
 *
 * Two of DocuSign's standard reports are profiled here. Three of its exports
 * are deliberately not, and the reasons are written down rather than left as an
 * absence somebody re-litigates in six weeks.
 *
 * ── Why DocuSign is profileable where Jotform is not ────────────────────────
 *
 * `forms.ts` refuses Jotform because its columns are renameable by double
 * clicking the heading, so two exports of the same form carry different columns
 * with DIFFERENT NAMES and no signature can be trusted. DocuSign is the other
 * shape. It publishes an "Available columns for this report:" table on each
 * standard report's own help page, naming every column verbatim with a
 * description and marking the default set with an asterisk. The customer's
 * whole power over that catalog is stated in Modify Report Criteria: "Select
 * the checkbox for each column you want to include in the report... Reorder
 * columns by selecting the drag handles". SELECT and REORDER. The word rename
 * does not appear anywhere in the Reports bundle.
 *
 * Both halves of that are inert against this contract. `matchHeader` binds by
 * normalized NAME and never reads a column index, so reordering cannot move a
 * mapping. Deselecting a column produces a FALSE NEGATIVE — the field drops out
 * of the plan, or the signature stops matching and the file falls back to
 * inference — and never a silently wrong column. So the failure mode the
 * Jotform rule exists to prevent cannot occur here.
 *
 * ── The three DocuSign exports with no profile ──────────────────────────────
 *
 * DOWNLOAD FORM DATA is the Jotform shape exactly: its columns are the fields
 * the nonprofit drew onto its own documents. Its help page names one column
 * verbatim ("The Recipient Signed column represents...") and describes the rest
 * only in prose. One header is not a signature and the payload is customer
 * authored. It stays on inference.
 *
 * THE ENVELOPE REPORT is one row per envelope, and its own catalog says its
 * Recipient Name column reads the literal string "multiple" when an envelope
 * has more than one recipient. Importing that as a human is the exact silent
 * wrong value this directory exists to avoid, so no profile claims it. It is
 * also why the Envelope Recipient Report signs on Routing Order and Action:
 * neither appears in the Envelope Report's catalog at all, so a shorter
 * signature would let this profile claim that file.
 *
 * THE ENVELOPE STATUS REPORT is a per-status aggregate (Status, Total
 * Envelopes, Unique Senders, Total Recipients, Total Signers, Total Files,
 * Total Pages). It carries no person and nothing canonical.
 *
 * ── The identity columns that look like identity and are not ────────────────
 *
 * Three columns in the Envelope Recipient Report read like a stable person id
 * and none of them is one. Recipient ID is glossed on the report page as "The
 * Docusign ID for the recipient", but DocuSign's own eSignature reference
 * defines recipientId as a local reference unique WITHIN an envelope, normally
 * 1, 2, 3 — using it would merge every "recipient 1" in the account into one
 * human. Account ID prints the sentinel "cccccccc-cccc-cccc-cccc-cccccccccccc"
 * for any recipient without a DocuSign account, which for a nonprofit's
 * volunteers is most of them, and would collapse them all into one record. User
 * ID is genuinely stable but is populated only "If the recipient is also a
 * Docusign user". None of the three is mapped.
 *
 * So identity falls to the email when the org added that column and to the name
 * when it did not, and both objects on both reports use the SAME candidate list
 * in the SAME order. That is what makes `engagement.person_id` equal the
 * `person` record's `external_id` on the default column set, which is the whole
 * point of an id field here and the thing three earlier profiles got wrong.
 *
 * ── No role is assigned, and that is the sector call, not a shortcut ────────
 *
 * A DocuSign recipient list is not a constituent list. One account sends
 * volunteer waivers, board conflict-of-interest forms, vendor contracts, grant
 * agreements, offer letters and I-9s. Defaulting these people to `donor` would
 * put job applicants and vendors in the donor list on day one. The sender
 * columns are the nonprofit's own staff and produce no person at all.
 */

/**
 * The four Delivery Method values both report pages publish. They are not
 * DocuSign's whole set: the v2.1 eSignature spec gives every recipient type a
 * `deliveryMethod` of "email, fax, SMS, WhatsApp, offline", so `fax` and
 * `offline` exist today and are simply undocumented on the report page. An
 * unlisted value falls through the enum transform as its own text, which is
 * named in knownGaps.
 */
const DELIVERY_CHANNEL: Record<string, string> = {
  email: 'email',
  sms: 'sms',
  // Both notifications go out; email is the one that always accompanies the
  // other, and the envelope's own Sent status is defined by the email.
  'email + sms': 'email',
  'email+sms': 'email',
  // The canonical channel set has no WhatsApp value. `sms` is the only
  // phone-delivered value in it and is what the operator means by "the link
  // went to their phone". Named in knownGaps because it is an approximation.
  whatsapp: 'sms',
};

const DATE: readonly Transform[] = [{ kind: 'date' }];
const CHANNEL: readonly Transform[] = [{ kind: 'enum', values: DELIVERY_CHANNEL }];

/**
 * Identity, in one place because the two objects and the two reports must agree
 * on it exactly. Email first when the org added the column, name otherwise, and
 * the name fallback is what keeps an engagement attached to its person on an
 * unmodified report.
 */
const RECIPIENT_ID = ['Recipient Email', 'Recipient Name'];

/* ── Envelope Recipient Report ───────────────────────────────────────────────
 *
 * One row per recipient per envelope. The default columns, asterisked on
 * DocuSign's page, are exactly: Envelope ID, Subject, Status, Sender Name,
 * Recipient Name, Routing Order, Action, Sent On, Completed On, Completion Time
 * (DD:HH:MM). Everything else below is optional and has to be checked on in
 * Edit Columns.
 *
 * ── Why no gap here tells you to check one on ────────────────────────────────
 *
 * Two of them used to. Both were wrong in the same way, and the way is worth
 * stating once because it will catch the next profile too: a `from` list and an
 * `externalIdFrom` list are resolved against the HEADERS once per file, not per
 * row. They are a preference order over column SETS, never a per-row fallback.
 * So telling an operator to add an optional column is telling them to switch
 * every row onto that column, including the rows where it is empty, and an
 * empty cell falls back to nothing rather than to the next candidate.
 *
 * Both instructions were measured against the real importer before this was
 * written. Adding "Time Envelope Sent" rejected 3 of 7 engagements. Adding
 * "Recipient Email" merged two different legal entities into one engagement,
 * orphaned two more, and re-keyed all 14 records. Each is now disclosed with
 * its own numbers, and the mappings are unchanged: the optional columns are
 * still the better value on the rows that carry them, and the honest answer to
 * a column that is better when present and harmful when half empty is to say
 * so, not to quietly stop reading it.
 */

export const DOCUSIGN_ENVELOPE_RECIPIENT: ConnectorProfile = {
  connector: 'docusign',
  exportName: 'Envelope Recipient Report',
  // Four default columns. Routing Order and Action are the discriminators: the
  // Envelope Report, the Failed Delivery Report and the Envelope Authentication
  // Report contain neither, so none of them can be claimed by this profile.
  // Three of the four are signed on without being read, and all three are named
  // in knownGaps with the reason, which is the standard this directory holds.
  signature: ['Envelope ID', 'Recipient Name', 'Routing Order', 'Action'],
  objects: [
    {
      object: 'person',
      externalIdFrom: RECIPIENT_ID,
      fields: [
        {
          // One unsplit string the sender typed when addressing the envelope.
          // Deliberately NOT run through name_part: a Seal recipient is a legal
          // entity, and sender-typed names arrive as "Dr. Jane Q. Smith" or
          // "Smith Family Trust" as readily as "First Last". A wrong split is
          // worse than no split and the canonical model accepts full_name alone.
          to: 'full_name',
          from: ['Recipient Name'],
        },
        { to: 'email', from: ['Recipient Email'] },
        {
          // A delivery address, not a contact number. DocuSign: "The phone
          // number used to send envelope notifications to the recipient." It is
          // populated only when Delivery Method was SMS, Email + SMS or
          // WhatsApp, and blank for the ordinary email envelope.
          to: 'phone',
          from: ['Recipient Phone Number'],
        },
        // No role. See the header: this roster is waivers, contracts and offer
        // letters in one file, and there is no column that separates them.
      ],
    },
    {
      // No externalIdFrom. Nothing in this report identifies a recipient WITHIN
      // an envelope in a way that is also stable ACROSS envelopes: Envelope ID
      // is envelope-scoped and would give every signer of one envelope the same
      // engagement id, and Recipient ID is the per-envelope ordinal above. So
      // the id is synthesized from the mapped values, which include person_id,
      // and the residual collapse is named in knownGaps.
      object: 'engagement',
      fields: [
        {
          // Two different vendor timestamps, best first, bound once per FILE.
          // "Time Envelope Sent" is per recipient — "This can be different than
          // the Sent On date and time depending on the recipient's routing
          // order" — and wins whenever the org added it. "Sent On" is a default
          // column and is when the envelope was FIRST sent, which is the same
          // moment for a routing-order-1 recipient and early for everyone
          // after.
          //
          // ORDER OF CANDIDATES IS NOT A PER-ROW FALLBACK, and reading it as
          // one is what made an earlier version of this profile recommend
          // adding the optional column as a free improvement. `planField` calls
          // `matchHeader` on the HEADERS, once, so the moment "Time Envelope
          // Sent" is present "Sent On" is never read again on any row. A blank
          // cell then yields null, occurred_at is required, and the whole
          // engagement is rejected. DocuSign blanks that cell for a recipient
          // the envelope has not been routed to yet and for every electronic
          // seal (v2.1 `sealSign.sentDateTime`: "Not applicable"). Measured:
          // 7 recipients -> 7 engagements on the default column set, 4 with the
          // column added, 3 rejected on an empty occurred_at.
          //
          // The candidate stays anyway. It is the RIGHT value on the rows that
          // have it, dropping it would throw away real per-recipient accuracy
          // to make a fixture look tidy, and the contract has no way to say
          // "prefer this column but fall back per row". So the cost is
          // disclosed in knownGaps instead of hidden by a shorter list. Do not
          // "fix" this by deleting the first candidate.
          //
          // Deliberately not Completed On or Sign Date: both are blank for
          // sent, delivered, declined and voided envelopes, so keying on them
          // would drop exactly the unsigned population a nonprofit wants to see.
          // "Time Envelope Sent" is a weaker case of the same failure, which is
          // why it is named rather than recommended.
          to: 'occurred_at',
          from: ['Time Envelope Sent', 'Sent On'],
          transforms: DATE,
        },
        {
          // Read from the column when the org added it, and `email` otherwise.
          // The default is not a guess: SMS and WhatsApp delivery are add-ons,
          // and DocuSign defines the envelope's Sent status as "The email
          // notification has been sent to at least one recipient".
          to: 'channel',
          from: ['Delivery Method'],
          transforms: CHANNEL,
          default: 'email',
        },
        {
          // The organization sent this document and asked the person to act.
          // This is the inversion of the Typeform and SurveyMonkey profiles,
          // where the respondent came to the organization.
          to: 'direction',
          from: [],
          default: 'outbound',
        },
        {
          // The only column that says what the person was asked to sign. It is
          // blank on some rows by DocuSign's own design; see knownGaps.
          to: 'subject',
          from: ['Subject'],
        },
        {
          // The SAME candidate list, in the same order, that `person` uses as
          // its externalIdFrom, so the two bind to the same column and the
          // engagement resolves to the person it came from. On the default
          // column set that column is Recipient Name.
          to: 'person_id',
          from: RECIPIENT_ID,
        },
        // source_updated_at is deliberately NOT taken from Status Changed Date.
        // That column is "the date and time of the last status change for the
        // ENVELOPE", so on a multi-recipient envelope it stamps one person's
        // touch with another person's action. It stays verbatim in the residue.
      ],
    },
  ],
  knownGaps: [
    'THE SUBJECT IS BLANK ON SOME ROWS, BY DESIGN. DocuSign states it in the Recipient Name description: "If there is more than one recipient in the same routing order for an envelope, the Subject, Status, and Sender columns is only shown for one recipient and blank for the others in the routing order." So an envelope sent to several people who can sign in parallel imports one engagement carrying the subject and the rest with none. The person records are unaffected. This does not apply to a bulk send, which creates a separate envelope per recipient.',
    'ON AN UNMODIFIED REPORT THE TIME IS THE ENVELOPE\'S, NOT THE RECIPIENT\'S. The default columns carry "Sent On", which is when the envelope was FIRST sent, so a recipient in routing order 2 or later is dated to the moment the person ahead of them was reached rather than their own. This profile reads "Time Envelope Sent" instead on any report that carries it, because that column is the per recipient time. An earlier version of this note told you to add that column and called it one checkbox. That was wrong. The next two gaps are what adding it actually does, measured, and neither of them is free.',
    'ADDING "Time Envelope Sent" DROPS ENGAGEMENTS INSTEAD OF CORRECTING THEM. A column list binds once per FILE, never per row, so as soon as that column is present "Sent On" is never read again and a blank cell has nothing to fall back to. The time is required on an engagement, so the row is rejected and only the person imports. DocuSign leaves that cell blank for two populations this report is full of: a recipient the envelope has not been routed to yet, because the column is "the date and time the envelope was sent to this recipient" and there is no such moment before their turn, and every electronic seal, because DocuSign\'s own v2.1 API spec gives the seal recipient no sent time at all ("Not applicable") while the seal gap in this list says seals will be in your file and cannot be filtered out. Measured on the real importer over seven recipients across two envelopes: the default export produced 7 people and 7 engagements with nothing rejected; the identical file with "Time Envelope Sent" added produced 7 people and 4 engagements, with 3 rejected, each naming the empty time. If you want recipient accurate dates, add the column AND filter the report to completed envelopes, and expect the seals to drop out.',
    'CHANGING WHICH COLUMNS YOU EXPORT RE-KEYS WHAT YOU ALREADY IMPORTED. This report has no id column, so a record\'s id is built by hashing the values that were mapped. Change the column set and the mapped values change, so the ids change, and the next import writes new records beside the old ones instead of updating them. Measured on the real importer against the same seven recipient file: adding "Time Envelope Sent" left 3 engagements matching, gave 1 a new id and removed 3 altogether, and left all 7 people untouched; adding "Recipient Email" gave a new id to all 7 engagements AND all 7 people. That is not a reason never to change the column set. It is a reason to settle the column set once, before the first import you intend to keep, rather than after.',
    'DATES ARE READ IN US ORDER, AND THIS PROFILE CANNOT CHANGE THAT. DocuSign publishes no sample date cell for these reports and renders them per account region, so 03/04/2026 is read as 4 March. Declaring the day-first flag would not help: these columns carry a time as well as a date, and a cell like "3/4/2026 09:12:00 am" is handed to the platform date parser, which is US-ordered whichever way the flag is set. Measured, both ways, on the real parser. If the account is set to a day-first region, check any row whose day is above 12 before confirming the import.',
    "THE TIMES CARRY NO TIME ZONE. DocuSign renders report timestamps in the account's zone and writes no marker in the cell, so they are read in the zone of the machine doing the import. An envelope sent near midnight can land on the neighbouring day.",
    'THERE IS NO ENGAGEMENT ID IN THIS REPORT. Recipient ID is a per-envelope ordinal, not a person, and Envelope ID names the envelope rather than the touch, so ids are synthesized from the mapped values. Two recipients with the SAME NAME on the same envelope collapse into one engagement, and a corrected re-export creates new records rather than updating. Envelope ID and Routing Order together would make the id per recipient by construction, and both are default columns already in your file, but the canonical model has no field that means an envelope or a routing order, so there is nowhere honest to put them and they stay verbatim in the residue beside every record instead. An earlier version of this note told you to add Recipient Email to remove the same-name case. It does remove that case. The next gap is the case it creates, which is bigger.',
    "ADDING Recipient Email BREAKS IDENTITY ON EVERY ROW WHOSE EMAIL CELL IS EMPTY. Identity is chosen once per FILE, not per row: with the column absent both objects key on Recipient Name, and with it present both key on Recipient Email for every row, so a row whose email happens to be blank falls back to nothing rather than to the name. That person is then keyed on a hash of its own values instead of an identity, and its engagement carries no person_id at all, which is a touch attached to nobody. Two such rows on the SAME envelope are worse: DocuSign blanks Subject, Status and Sender for every co-recipient after the first in a routing order, so the values that remain are envelope wide and identical, and the two engagements collapse into one record with no rejection and no warning. This is not a corner case. DocuSign's v2.1 spec gives an email to every recipient type except the electronic seal, so a seal row has a blank email by construction, and the seal gap in this list says seals will be in your file. Measured on the real importer, seven recipients including two seals on one envelope: with Recipient Email added, 7 engagements came out with only 6 distinct ids, the two seals merged into one record, 2 engagements had no person_id, and 2 of the 7 people were keyed on a hash. Add the column if your recipients all have email addresses and you are settling the column set before your first real import. Do not add it because a note in this file told you to.",
    'AN ENVELOPE DELIVERED OVER WHATSAPP IS RECORDED AS SMS. The canonical channel set has no WhatsApp value and sms is the only phone-delivered one in it. "Email + SMS" is recorded as email. The report page publishes four Delivery Method values and all four are mapped, but that is the report page, not DocuSign: the v2.1 API spec lists fax and offline alongside them today, so a value outside the four is a thing that already exists rather than one DocuSign might add later. Any such value is written through as its own text rather than a canonical channel, which is the one way this field can carry something outside the enum.',
    'A ROW WHOSE DELIVERY METHOD CELL IS EMPTY IS REJECTED RATHER THAN GUESSED. Channel is required, so that engagement appears in the rejection list naming the empty field. The person still imports. This only arises on a report that has the Delivery Method column at all.',
    'ELECTRONIC SEAL RECIPIENTS ARE IMPORTED AS PEOPLE. DocuSign says seals "represent legal entities rather than individuals", and there is no way to filter rows here. Recipient Type is the column that would tell you and it is not a default. Filter the report before exporting, or expect a handful of company names in the person list.',
    'A VOIDED OR DECLINED ENVELOPE STILL PRODUCES AN ENGAGEMENT, and nothing on the record marks it as reversed. That is the right answer here rather than a hidden one: the organization did send the document, the touch happened, and no money is involved in this file, so there is no total for a reversal to inflate. Status, Action, Declined Reason and Envelope Voided Reason all ride through verbatim, so the outcome is readable beside the record rather than in it.',
    'Envelope ID, Routing Order and Action are signed on and not read. Envelope ID and Routing Order are the only pieces of envelope structure in the file and there is no canonical field for either. Action is this recipient\'s last state (Sent, Delivered, Completed, Declined, AutoResponded, Created); it is left verbatim rather than inferred into an "opened" flag, because reading Declined as evidence the person opened the document would be our inference, not DocuSign\'s statement. All three are preserved beside every record.',
    "The sender is not imported. Sender Name, Sender Email and Sender User ID are the nonprofit's own staff, and an employee sending an envelope is not a person-as-constituent.",
    'Recipient Phone Number is a notification address, not roster coverage. It exists only for envelopes delivered by SMS or WhatsApp, so on an ordinary account nearly every person imports without a phone, and that is the file being honest rather than the import failing.',
    "No profile has yet been run against a real file from a real organization. The column names come from DocuSign's published catalog, last updated 6 November 2025. A first live export is expected to correct header wording, not this structure.",
  ],
};

/* ── Recipient Activity Report ───────────────────────────────────────────────
 *
 * One row per recipient, with counts across the report's date range. Its
 * published catalog is eight columns and, unlike both Envelope report pages,
 * it carries NO asterisks and no "*Default report columns" footnote — so
 * nothing here claims any of them is a default. If an org has deselected a
 * signature column the file simply falls back to inference.
 *
 * It yields a person and no engagement: every other column is a sum over the
 * range, and `engagement.occurred_at` is required and has no source here.
 * Inventing a time from a count is exactly the silent wrong number this
 * directory exists to prevent.
 */

export const DOCUSIGN_RECIPIENT_ACTIVITY: ConnectorProfile = {
  connector: 'docusign',
  exportName: 'Recipient Activity Report',
  // "Envelopes Received" and "Completion Rate" together appear in no other
  // profile in this directory and in no other DocuSign report. Recipient Name
  // is read; the other two are named below.
  signature: ['Recipient Name', 'Envelopes Received', 'Completion Rate'],
  objects: [
    {
      object: 'person',
      // The same list, in the same order, as the Envelope Recipient Report, so
      // one human gets one id across both reports rather than two records.
      externalIdFrom: RECIPIENT_ID,
      fields: [
        { to: 'full_name', from: ['Recipient Name'] },
        { to: 'email', from: ['Recipient Email'] },
        { to: 'phone', from: ['Recipient Phone Number'] },
      ],
    },
  ],
  knownGaps: [
    'THIS REPORT CARRIES NO ENGAGEMENT. Envelopes Received, Envelopes Requiring Signature, Envelopes Not Signed, Completion Rate and Average Completion Time are all sums across the date range you chose, and a canonical engagement needs the moment a single touch happened. All five ride through verbatim beside each person. For the touches themselves, import the Envelope Recipient Report.',
    "THE COUNTS ARE SCOPED TO THE REPORT'S DATE RANGE, not to the account's history, so re-running it over a different range changes every number without changing a single person. Nothing in the file records which range produced it.",
    'DocuSign publishes no default-column marking for this report, unlike both Envelope reports. Nothing here assumes any column is present: a deselected signature column means the file is not claimed by this profile and falls back to inference, and a deselected mapped column drops that field.',
    'IDENTITY IS THE EMAIL, OR THE NAME WHEN THE EMAIL COLUMN IS ABSENT. On the name fallback two different people who share a name become one record. The choice is made once per FILE and not per row, so with the column present a row whose email cell is blank falls back to nothing rather than to the name, and that person is keyed on a hash of its own values instead of an identity. Adding or removing the column also re-keys every person in the report, so the next import writes new records beside the old ones instead of updating them. Either reading is stable on its own; what costs you is switching between them after an import you meant to keep. Settle the column set before the first one.',
    'No role is assigned, for the same reason as the other report: this is everyone the organization has ever sent a document to, not a constituent list.',
    "No profile has yet been run against a real file from a real organization. The column names come from DocuSign's published catalog, last updated 25 July 2025.",
  ],
};

export const DOCUSIGN_PROFILES: readonly ConnectorProfile[] = [
  DOCUSIGN_ENVELOPE_RECIPIENT,
  DOCUSIGN_RECIPIENT_ACTIVITY,
];
