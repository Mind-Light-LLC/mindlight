import type { ConnectorProfile } from '../profile.ts';

/**
 * Messaging and meetings: Twilio and Zoom.
 *
 * Cell C2.8 of `docs/product/CONNECTOR_PROGRAM.md` (ledger T229). These two
 * connectors share nothing except the reason they were hard to write down: both
 * vendors document what their reports CONTAIN and neither documents what the
 * exported FILE looks like. Everything below is written against the one
 * artifact each vendor does publish column names for, and the halves they do
 * not publish are named here rather than guessed at.
 *
 * ── Twilio: the console CSV is not the schema, the API is ────────────────────
 *
 * Twilio's Console has an "export to CSV" on the messaging log, and Twilio
 * publishes no column list for it anywhere. Worse than absent: the log screen's
 * own vocabulary already disagrees with the API's. The screen labels a message
 * "incoming, outgoing, reply" while the Message resource's `direction` is
 * `inbound`, `outbound-api`, `outbound-call`, `outbound-reply`, which is direct
 * evidence that the console re-labels values, and therefore probably re-labels
 * headers too.
 *
 * So the Twilio profile below is written against the field names Twilio DOES
 * publish: the Message resource properties, which the Bulk Export day files
 * emit verbatim as JSON keys. Relied on:
 *
 *   https://www.twilio.com/docs/messaging/api/message-resource
 *     account_sid, api_version, body, date_created, date_sent, date_updated,
 *     direction, error_code, error_message, from, messaging_service_sid,
 *     num_media, num_segments, price, price_unit, sid, status,
 *     subresource_uris, to, uri
 *   https://www.twilio.com/docs/usage/bulkexport/day
 *     the same keys minus price_unit, api_version, error_message, uri and
 *     subresource_uris, one record per line, timestamps UTC ISO 8601
 *
 * This costs less reach than it looks. `normalizeHeader` strips case and
 * punctuation, so `date_sent` and a column headed "Date Sent" collapse to the
 * same key, and a console export that happens to use the human spelling of a
 * published field still matches. What is NOT claimed is a console header the
 * API has no name for.
 *
 * ── Zoom: one published column list, and it is not the obvious one ───────────
 *
 * Zoom publishes no header row for Reports > Usage participants, for the
 * webinar Attendee report, or for the registration report. All three are
 * described in prose only. Three further properties make header matching on
 * them structurally unsafe rather than merely undocumented: report language
 * follows the account language setting, the "Export with meeting data" and
 * "Show unique users" checkboxes change the file's shape from the same button,
 * and one screen carries three different export buttons.
 *
 * The one Zoom export with a published column list is the Attendee Log, and
 * that is the only Zoom file profiled here. Relied on:
 *
 *   https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0058383
 *     User Name, User Email, Meeting ID, Topic, Host, Participants, Start Time,
 *     End Time, User Join Status, Join Time, Leave Time, Screen Share Used,
 *     File transfer Used, Recording Used, Video Used, Phone Used, VOIP Used,
 *     Chat Used, Meeting Encryption Status
 *
 * That is a column SELECTOR list rather than a proven header row, which is
 * stated in the profile's gaps. It is safe to act on anyway, because the way
 * this profile fails is by not firing: a file whose headers differ falls
 * through to inference, which is where Zoom is today.
 */

/* ── Twilio ──────────────────────────────────────────────────────────────── */

export const TWILIO_MESSAGES: ConnectorProfile = {
  connector: 'twilio',
  exportName: 'Message log',
  // All three are Message resource properties, so a file that carries them is
  // a message log and not something else in the sector. `body` alone would be
  // far too common; `date_sent` alone matches half the CRMs in this directory.
  signature: ['date_created', 'direction', 'body'],
  objects: [
    {
      object: 'engagement',
      externalIdFrom: ['sid', 'MessageSid', 'Message Sid'],
      fields: [
        {
          // date_created, not date_sent, and this is the load bearing choice in
          // the profile. date_sent is null until a carrier accepts the message,
          // so every queued, scheduled and failed row has an empty one, and a
          // field binds to a header once per FILE rather than per row: naming
          // date_sent first would not fall back, it would reject every message
          // that never went out. Those are exactly the rows an operator opens
          // the log to find. The two differ by seconds on a normal send, and
          // date_sent survives verbatim for anyone who needs the difference.
          to: 'occurred_at',
          from: ['date_created', 'Date Created'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'channel', from: [], default: 'sms' },
        {
          // Twilio has one inbound value and three outbound ones, split by what
          // created the message rather than by which way it travelled. The
          // canonical enum only asks who initiated, so all three collapse.
          // Which of the three it was survives verbatim in the residue.
          to: 'direction',
          from: ['direction', 'Direction'],
          transforms: [
            {
              kind: 'enum',
              values: {
                inbound: 'inbound',
                'outbound-api': 'outbound',
                'outbound-call': 'outbound',
                'outbound-reply': 'outbound',
              },
            },
          ],
        },
        // An SMS has no subject line. `subject` is the only free text field on
        // an engagement, so the message body fills it rather than being lost,
        // and the gaps below say so in the words the importer reads.
        { to: 'subject', from: ['body', 'Body'] },
      ],
    },
  ],
  knownGaps: [
    'NO PERSON IS IMPORTED, on purpose. The constituent is the from number on an inbound message and the to number on an outbound one, and a profile maps by column rather than by cell value, so neither can fill a person phone without being wrong half the time. Both numbers ride along verbatim on every engagement.',
    'The message body fills the subject field, because an engagement has no body of its own. A long text is carried whole, but it will read as a subject line wherever subjects are displayed.',
    'The engagement is timed from date_created rather than date_sent, so a scheduled message reads as having happened when it was queued. date_sent is preserved verbatim, and it is empty on anything a carrier never accepted.',
    'Delivery outcome is not mapped. Twilio has fourteen status values (queued, sending, sent, delivered, undelivered, failed, receiving, received, accepted, scheduled, read, partially_delivered, canceled) and the canonical model has no delivery state on an engagement, so status, error_code and error_message stay verbatim.',
    'Cost and size are not mapped. price, price_unit, num_segments and num_media have no canonical home, which means an imported log cannot answer what the campaign cost.',
    'Media on an MMS is a URL list behind a subresource, not a column, so an imported MMS carries its text and not its attachments.',
    'This profile is written from the Message resource and Bulk Export field names, which Twilio publishes. It is NOT written from the Console message-log CSV, whose headers Twilio publishes nowhere and whose own screen labels directions as incoming, outgoing and reply rather than the API values. A console export that uses different headers falls through to inference rather than being mapped wrongly.',
  ],
};

/* ── Zoom ────────────────────────────────────────────────────────────────── */

export const ZOOM_ATTENDEE_LOG: ConnectorProfile = {
  connector: 'zoom',
  exportName: 'Attendee log',
  // Meeting ID and Topic together are Zoom's shape and nothing else's, and
  // Join Time separates the per-attendee log from a meeting-level list.
  signature: ['Meeting ID', 'Topic', 'Join Time'],
  objects: [
    {
      object: 'event',
      externalIdFrom: ['Meeting ID'],
      fields: [
        { to: 'name', from: ['Topic'] },
        { to: 'starts_at', from: ['Start Time'], transforms: [{ kind: 'date' }] },
        { to: 'ends_at', from: ['End Time'], transforms: [{ kind: 'date' }] },
        { to: 'attendee_count', from: ['Participants'], transforms: [{ kind: 'number' }] },
      ],
    },
    {
      object: 'person',
      // Zoom's own id for an attendee is not in this log. The email is the only
      // stable identifier the file carries, and it is present for account users
      // and absent for guests, which is stated in the gaps.
      externalIdFrom: ['User Email'],
      fields: [
        { to: 'full_name', from: ['User Name'] },
        { to: 'email', from: ['User Email'] },
        // Attendee, not donor. A Zoom log is full of staff, board members and
        // strangers, and filing them as donors would overstate the donor count
        // on the first day of a migration.
        { to: 'roles', from: [], default: 'attendee' },
      ],
    },
    {
      object: 'registration',
      fields: [
        { to: 'event_id', from: ['Meeting ID'] },
        { to: 'person_id', from: ['User Email'] },
        { to: 'checked_in_at', from: ['Join Time'], transforms: [{ kind: 'date' }] },
        // A row exists in the attendee log because the person was in the
        // meeting, so attended is a fact about the file rather than a guess.
        // User Join Status is left verbatim: Zoom does not publish its values.
        { to: 'status', from: [], default: 'attended' },
      ],
    },
  ],
  knownGaps: [
    'THIS IS THE ATTENDEE LOG, NOT THE USAGE REPORT. Reports, Usage, participants is a different and more common file, and Zoom publishes no header row for it, so it stays on inference. The webinar attendee and registration reports are undocumented in the same way and are equally unclaimed.',
    "The column list this profile matches on is the report builder's column SELECTOR, which is the only list Zoom publishes. It is not a proven header row, and every column in it can be switched off, so an export with the signature columns deselected falls through to inference rather than being read wrongly.",
    'Zoom report language follows the account language setting, so a non-English account produces headers this profile cannot match. That is a miss, not a mis-mapping.',
    'Duration is not imported. The log has Join Time and Leave Time and the canonical registration has neither a leave time nor a duration, so time in session must be derived downstream from the residue.',
    'A guest has no User Email, so a guest attendee arrives with a synthesized id and cannot be matched to an existing person. Zoom fills the email only for signed-in account users.',
    'The feature columns (Screen Share Used, File transfer Used, Recording Used, Video Used, Phone Used, VOIP Used, Chat Used, Meeting Encryption Status) and Host and User Join Status are preserved verbatim. None of them describes a person, an event or an attendance in the canonical sense.',
    'Nothing here is money. A Zoom meeting has no ticket and no amount paid, so amount_paid and ticket_type stay empty on every registration this produces.',
  ],
};

export const COMMS_PROFILES: readonly ConnectorProfile[] = [TWILIO_MESSAGES, ZOOM_ATTENDEE_LOG];
