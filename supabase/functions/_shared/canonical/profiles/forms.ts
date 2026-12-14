import type { ConnectorProfile } from '../profile.ts';

/**
 * Form and survey exports: Typeform and SurveyMonkey. Not Google Forms, and
 * not Jotform, and that is the substance of this file rather than an omission.
 *
 * Cell C2.3 of `docs/product/CONNECTOR_PROGRAM.md` (ledger T224).
 *
 * ── Why a form tool is the hardest thing in this directory to profile ────────
 *
 * Every other family here exports a schema the VENDOR designed. A Bloomerang
 * transaction report has the columns Bloomerang chose, and they are the same
 * for every org running Bloomerang. A form export does not work that way: after
 * a handful of fixed metadata columns, THE COLUMNS ARE THE QUESTIONS THE
 * NONPROFIT WROTE. There is no vendor schema to write down, because the schema
 * is authored fresh by each org and changes when they edit the form.
 *
 * That inverts the usual risk. Elsewhere a missing profile is the failure mode.
 * Here a profile is the failure mode, because a signature built out of somebody
 * else's question wording will match a real file and silently map the wrong
 * column. Header inference already keeps every unrecognised column verbatim, so
 * the cost of NOT profiling a form tool is small and the cost of profiling it
 * wrong is a wrong answer that looks right.
 *
 * So the rule this file follows: map the vendor's FIXED metadata and nothing
 * else. The questions stay unmapped and ride through as residue, which is what
 * `runIntake` does with them anyway. A narrow profile that gets the submission
 * time and the respondent right is worth having. A wide one is a trap.
 *
 * ── Google Forms and Jotform have NO PROFILE, deliberately ───────────────────
 *
 * Both were researched to the same standard as the two below and neither
 * vendor publishes the header text of its export. This is recorded here rather
 * than left as an absence somebody re-litigates in six weeks.
 *
 * GOOGLE FORMS. The three responses articles (support.google.com/docs/answer
 * /139706, /2917686, /7032287) and the email-collection article
 * (support.google.com/appsheet/answer/14915518) describe the workflow, confirm
 * that the two collection modes are labelled "Verified" and "Responder input",
 * and never name a single column. "Timestamp" and "Email Address" are repeated
 * everywhere in third party blog posts and appear in no Google document. The
 * Forms API is a different namespace that cannot help header matching
 * (`createTime`, `respondentEmail`, `totalScore`). Google Forms headers are
 * also localized to the form's language, so even a confirmed English literal
 * would only cover English forms.
 *
 * JOTFORM. The export article (jotform.com/help/73) names the three menu items
 * and no columns at all. The one column Jotform documents by name is
 * "Submission ID" (jotform.com/help/549), and it is HIDDEN BY DEFAULT. The
 * export mirrors the Tables view, whose columns are user reorderable, user
 * renameable by double clicking the heading, and individually hideable
 * (jotform.com/help/1014, /1012), so two exports of the same form can carry
 * different columns with different names. There is no stable signature to be
 * had, from documentation or from a sample.
 *
 * Both stay on inference until somebody puts a real export file in front of
 * this directory. A profile written from a sample is legitimate; a profile
 * written from a blog post is not.
 */

/* ── Typeform ────────────────────────────────────────────────────────────────
 *
 * Three fixed columns, and Typeform states all three verbatim in
 * help.typeform.com/hc/en-us/articles/360029253732 ("Working with your
 * responses", section "Downloading responses"):
 *
 *   Start Date   when the respondent opened the form link
 *   Submit Date  when the respondent submitted
 *   Network ID   a random string unique to the respondent's IP address
 *
 * Everything else in the file is questions, variables, hidden fields, scores,
 * a Tags column, and (for forms made after 10 June 2025) an Ending column.
 * Export times are UTC.
 */

export const TYPEFORM_RESPONSES: ConnectorProfile = {
  connector: 'typeform',
  exportName: 'Responses export',
  // All three fixed columns, because all three are unconditional and the trio
  // is unmistakably Typeform. Two of them are signed on without being mapped,
  // which is legitimate here and only here: a signature header must be either
  // read or named in knownGaps, and both are named, with the reason.
  signature: ['Start Date', 'Submit Date', 'Network ID'],
  objects: [
    {
      object: 'engagement',
      fields: [
        {
          // Submit Date alone. Listing Start Date after it would look like a
          // fallback and would not be one: a field binds to a header once per
          // FILE, from which columns exist, not per row. In a file carrying
          // both columns Submit Date always wins, so a response with a blank
          // one is rejected with the reason named rather than quietly dated
          // from when the respondent opened the link.
          to: 'occurred_at',
          from: ['Submit Date'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'channel', from: [], default: 'form' },
        { to: 'direction', from: [], default: 'inbound' },
      ],
    },
  ],
  knownGaps: [
    "NO QUESTION IS MAPPED, on purpose. Every column after the three fixed ones is wording the nonprofit chose, and a mapping written against one org's question text would silently claim another org's file. All of it is preserved verbatim beside the engagement.",
    "Network ID is a random string derived from the respondent's IP address. It is not mapped, and it is deliberately not used as the record id: it identifies a network rather than a response, so two people answering from one office would merge into one record.",
    'Start Date is not mapped. A canonical engagement carries one time and the submission is the event, so the moment the respondent opened the link stays verbatim. It is worth keeping, because Typeform documents no time to complete column and the pair is the only way to derive one.',
    'A RESPONSE WITH NO SUBMIT DATE IS REJECTED, not imported at the wrong time. An unfinished response has a start and no submit, and the importer names it in the rejection list with the reason rather than dating it from when the link was opened.',
    'THERE IS NO RECORD ID. Typeform documents a Token column for its Google Sheets integration and nothing equivalent for the CSV, and the "#" column named in community posts appears in no Typeform document. So ids are synthesized from the mapped values, which means two responses submitted in the same second collapse into one record, and a corrected re-export creates new records rather than updating.',
    'No person is imported. A respondent email exists only if the nonprofit asked for it as a question, which makes it a user-defined column like any other.',
    'A Multiple Choice question set to accept several answers drops its own column and emits one column per choice, so the shape of the residue changes with the question type, not only with the wording.',
    'Yes or No answers export as 1 and 0 in the CSV and as TRUE and FALSE through the Google Sheets integration, so the same question reads differently depending on which export the org used.',
  ],
};

/* ── SurveyMonkey ────────────────────────────────────────────────────────────
 *
 * The best documented export of the four tools in this cell. SurveyMonkey
 * publishes the metadata columns and their meanings in a table at
 * help.surveymonkey.com/en/surveymonkey/analyze/xls-exports/ ("Spreadsheet
 * Organization"), and states that the CSV and XLS carry the same raw data:
 *
 *   Respondent ID, Collector ID, Start Date, End Date, IP Address,
 *   Email Address, First Name, Last Name, Custom 1-6, then the questions,
 *   then Custom 7-50
 *
 * The last four of the metadata block are conditional on how the survey was
 * distributed: email, first name and last name exist only for the Email
 * Invitation and Text Message collectors, and IP Address only with IP tracking
 * on. That is why the person object below is built entirely of columns that
 * may be absent, which is safe: a field whose header is missing is dropped
 * from the plan rather than filled with a guess.
 */

export const SURVEYMONKEY_RESPONSES: ConnectorProfile = {
  connector: 'surveymonkey',
  exportName: 'Individual responses export',
  // Respondent ID is read as the record id, so this signs on nothing it does
  // not consume. All three are unconditional metadata columns.
  signature: ['Respondent ID', 'Start Date', 'End Date'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Respondent ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'email', from: ['Email Address'] },
        // No default role. The canonical role set has no value for "answered a
        // survey", and a respondent to a client feedback form is not a donor.
        // Filing them as one would put strangers in the donor list on day one.
      ],
    },
    {
      object: 'engagement',
      externalIdFrom: ['Respondent ID'],
      fields: [
        {
          // End Date is the submission, per SurveyMonkey's own definition:
          // "when the respondent submitted or last modified the survey". Start
          // Date is signed on but not mapped, for the same reason as Typeform:
          // one canonical time, and this is the one that means the response
          // happened.
          to: 'occurred_at',
          from: ['End Date'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'channel', from: [], default: 'form' },
        { to: 'direction', from: [], default: 'inbound' },
        { to: 'person_id', from: ['Respondent ID'] },
      ],
    },
  ],
  knownGaps: [
    'NO ANSWER IS MAPPED, on purpose. Everything between the metadata block and the trailing custom columns is the survey the nonprofit wrote, and it is preserved verbatim rather than guessed at.',
    'THE HEADER ROW MAY NOT BE ONE ROW. SurveyMonkey offers Standard, Condensed and Expanded column formats and describes only Standard as having "1 header row". Condensed is the default. If an export carries a second header row of answer choices, an importer that reads row one as headers will read row two as a response, so an export in Condensed or Expanded form needs checking before it is confirmed.',
    'Email Address, First Name and Last Name exist only when the survey went out through the Email Invitation or Text Message collector. A web link survey produces responses with no person at all, which is correct rather than missing.',
    'Start Date is not mapped. It is when the respondent opened the survey, and a canonical engagement holds one time, so the duration of a response has to be derived from the residue.',
    'IP Address is deliberately not mapped. It identifies a household or an office rather than a person, the canonical model has no field for it, and it is the kind of column an import should not quietly make queryable.',
    'Collector ID is not mapped. It names the distribution channel, and the title that would make it readable lives in a separate CollectorList file in the same export bundle, which this profile does not read. It stays verbatim.',
    'The Custom 1 to Custom 50 columns are contact variables the org defined, and they are split across the file: Custom 1 to 6 sit with the metadata and Custom 7 to 50 sit after the questions. All of them are treated as residue.',
    'Answers can be exported as numeric codes instead of text, and a matrix question spans several columns. Neither changes what is mapped here, but both change what the residue looks like.',
  ],
};

export const FORM_PROFILES: readonly ConnectorProfile[] = [
  TYPEFORM_RESPONSES,
  SURVEYMONKEY_RESPONSES,
];
