import type { ConnectorProfile } from '../profile.ts';

/**
 * Case and program management, and the referral networks beside it.
 *
 * Clarity HMIS is already mapped in `services.ts` and is not repeated here.
 *
 * ── What these systems are, and what we are allowed to want from them ────────
 *
 * These seven are the system of record for the people an organization serves.
 * They hold the most sensitive data in the sector: diagnoses, housing status,
 * immigration status, domestic violence history, benefit eligibility, and the
 * case worker's own notes. Mind Light reads an export to attribute services and
 * outcomes to programs and spending. It does not try to replace the case file,
 * and it does not want the case file.
 *
 * ── The refusal, stated once here and again in every knownGaps ───────────────
 *
 * Every profile below maps the OPERATIONAL spine only: when the service
 * happened, what it was, which program it belonged to, how much of it, where,
 * and how it ended. Diagnoses, assessment scores, demographics and the bodies of
 * case notes are left in the source system deliberately. None of them is mapped
 * to `note` or anywhere else, and no profile here emits a `note` object at all.
 *
 * That is a design decision, not an unfinished mapping, and the distinction
 * matters because the two look identical from outside. A future reader who finds
 * "Diagnosis" sitting in a record's `unmapped` residue should leave it there.
 * Whatever a file carries beyond the spine still rides along verbatim per the
 * honesty contract in `schema/types.ts`, so nothing is lost silently; it is
 * simply never promoted into a queryable field.
 *
 * `person` is therefore an identity stub: an external id and the role. That is
 * enough to count unduplicated people served, which is the number funders ask
 * for, and it is the most that can be taken without importing a case file.
 *
 * ── Column names are a claim until a real export proves them ─────────────────
 *
 * Apricot, ETO, CaseWorthy and Penelope all build reports out of forms the
 * customer designed, so two orgs on the same product emit different headers for
 * the same fact. CharityTracker, Unite Us and findhelp are more fixed but still
 * undocumented publicly. Every `from` list below is written wide for that
 * reason, and `signature` leans on each vendor's own distinctive noun (a
 * TouchPoint is ETO's, a Seeker is findhelp's) rather than on generic columns.
 *
 * ── Referrals ────────────────────────────────────────────────────────────────
 *
 * Unite Us and findhelp model a referral that may or may not close. Both are
 * mapped as a `service_delivery` whose `outcome` carries the resolution, which
 * is stated as a limit in their `knownGaps`: an open referral and a closed one
 * are the same object here, distinguished only by that string.
 */

export const APRICOT_SERVICE_RECORDS: ConnectorProfile = {
  connector: 'apricot',
  exportName: 'Service record report',
  signature: ['Participant ID', 'Service Name', 'Service Date'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Participant ID', 'Record ID'],
      fields: [{ to: 'roles', from: [], default: 'client' }],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Service Record ID', 'Record ID'],
      fields: [
        { to: 'person_id', from: ['Participant ID', 'Record ID'] },
        {
          to: 'occurred_at',
          from: ['Service Date', 'Date of Service'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'service_type',
          from: ['Service Name', 'Service Type', 'Service'],
          default: 'case_management_service',
        },
        { to: 'program_name', from: ['Program', 'Program Name'] },
        {
          to: 'quantity',
          from: ['Units', 'Quantity', 'Duration'],
          transforms: [{ kind: 'number' }],
        },
        { to: 'unit', from: ['Unit', 'Unit of Measure'] },
        { to: 'location', from: ['Site', 'Location', 'Program Site'] },
        { to: 'outcome', from: ['Outcome', 'Result'] },
        { to: 'funding_stream', from: ['Funding Source', 'Grant', 'Contract'] },
      ],
    },
  ],
  knownGaps: [
    'Assessment scores, eligibility answers and demographic form fields are not imported, by deliberate choice. Apricot forms are where an org records the most sensitive facts about a participant, and none of it is needed to attribute a service to a program.',
    'Case note bodies are not imported and are never mapped to note. Only the fact that a service happened is taken.',
    'Apricot reports are built from forms each org designed, so this column list is a claim until a real export confirms it. Headers it does not recognise ride along in the record residue rather than being dropped.',
  ],
};

export const ETO_TOUCHPOINTS: ConnectorProfile = {
  connector: 'eto',
  exportName: 'TouchPoint report',
  signature: ['Participant ID', 'TouchPoint Name', 'TouchPoint Date'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Participant ID', 'Participant Unique Identifier'],
      fields: [{ to: 'roles', from: [], default: 'client' }],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['TouchPoint ID', 'Response ID'],
      fields: [
        { to: 'person_id', from: ['Participant ID', 'Participant Unique Identifier'] },
        {
          to: 'occurred_at',
          from: ['TouchPoint Date', 'Date Taken', 'Response Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'service_type',
          from: ['TouchPoint Name', 'TouchPoint'],
          default: 'program_touchpoint',
        },
        { to: 'program_name', from: ['Program Name', 'Program'] },
        { to: 'quantity', from: ['Units', 'Duration', 'Hours'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: ['Unit', 'Unit of Measure'] },
        { to: 'location', from: ['Site', 'Site Name'] },
        { to: 'outcome', from: ['Outcome', 'Result', 'Disposition'] },
        { to: 'funding_stream', from: ['Funding Source', 'Contract'] },
      ],
    },
  ],
  knownGaps: [
    'TouchPoint answer values are not imported, by deliberate choice. A TouchPoint in ETO is a whole questionnaire and its responses routinely include health, income and family circumstances. Only the fact that the TouchPoint was taken is mapped.',
    'Assessments, demographics and case notes are refused for the same reason and are never mapped to note.',
    'A participant enrolled in several programs produces one row per TouchPoint, so counting rows counts touches rather than people. Use the person records for an unduplicated count.',
    'ETO TouchPoints are configured per site, so the same program at two sites can emit different headers. The column list here is the common shape, not a guarantee.',
  ],
};

export const CASEWORTHY_SERVICES: ConnectorProfile = {
  connector: 'caseworthy',
  exportName: 'Service report',
  signature: ['Client ID', 'Case ID', 'Service Date'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client ID', 'Client Number'],
      fields: [{ to: 'roles', from: [], default: 'client' }],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Service ID', 'Transaction ID'],
      fields: [
        { to: 'person_id', from: ['Client ID', 'Client Number'] },
        {
          to: 'occurred_at',
          from: ['Service Date', 'Date of Service'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'service_type',
          from: ['Service', 'Service Name', 'Service Type'],
          default: 'case_management_service',
        },
        { to: 'program_name', from: ['Program', 'Program Name'] },
        { to: 'quantity', from: ['Units', 'Quantity'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: ['Unit', 'Unit of Measure'] },
        { to: 'location', from: ['Site', 'Location', 'Office'] },
        { to: 'outcome', from: ['Outcome', 'Result', 'Disposition'] },
        { to: 'funding_stream', from: ['Funding Source', 'Contract', 'Grant'] },
      ],
    },
  ],
  knownGaps: [
    'Assessments, eligibility determinations, benefit amounts and demographic fields are not imported, by deliberate choice. CaseWorthy is often the county-mandated record for housing and behavioral health, and that content belongs to it.',
    'Case note bodies are not imported and are never mapped to note.',
    'The case is not modelled as its own object, so several services on one case read as several deliveries sharing a client rather than as one case with a history.',
    'CaseWorthy reports are built per implementation, so these headers are the common shape rather than a documented contract.',
  ],
};

export const CHARITYTRACKER_ASSISTANCE: ConnectorProfile = {
  connector: 'charitytracker',
  exportName: 'Assistance report',
  signature: ['Client ID', 'Assistance Date', 'Assistance Type'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client ID', 'Client Number'],
      fields: [{ to: 'roles', from: [], default: 'client' }],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Assistance ID', 'Record ID'],
      fields: [
        { to: 'person_id', from: ['Client ID', 'Client Number'] },
        {
          to: 'occurred_at',
          from: ['Assistance Date', 'Date of Assistance', 'Service Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'service_type',
          from: ['Assistance Type', 'Service', 'Category'],
          default: 'direct_assistance',
        },
        { to: 'program_name', from: ['Program', 'Assistance Program'] },
        { to: 'quantity', from: ['Amount', 'Assistance Amount'], transforms: [{ kind: 'money' }] },
        { to: 'unit', from: ['Unit', 'Unit of Measure'], default: 'usd' },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
        { to: 'location', from: ['Organization', 'Agency', 'Site'] },
        { to: 'outcome', from: ['Outcome', 'Result', 'Status'] },
        { to: 'funding_stream', from: ['Funding Source', 'Fund'] },
      ],
    },
  ],
  knownGaps: [
    'Shared case notes are not imported and are never mapped to note, by deliberate choice. CharityTracker notes are visible across every agency in the network, which makes them the most exposed free text in the sector and the last thing that should be copied into a second system.',
    'Demographics, income and household detail beyond household size are refused for the same reason.',
    'Assistance dollars land in quantity with unit usd because service_delivery carries no money field. They are money the organization SPENT on a client and must never be summed as revenue.',
    'Referrals live in a separate CharityTracker report and are not covered by this profile.',
  ],
};

export const UNITEUS_REFERRALS: ConnectorProfile = {
  connector: 'uniteus',
  exportName: 'Referral report',
  signature: ['Referral ID', 'Referral Status', 'Receiving Organization'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client ID', 'Case ID'],
      fields: [{ to: 'roles', from: [], default: 'client' }],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Referral ID'],
      fields: [
        { to: 'person_id', from: ['Client ID', 'Case ID'] },
        {
          to: 'occurred_at',
          from: ['Sent Date', 'Referral Date', 'Created Date'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'service_type', from: ['Service Type', 'Service'], default: 'referral' },
        { to: 'program_name', from: ['Program Name', 'Program'] },
        { to: 'location', from: ['Receiving Organization', 'Receiving Provider'] },
        { to: 'outcome', from: ['Referral Status', 'Resolution', 'Outcome', 'Status'] },
      ],
    },
  ],
  knownGaps: [
    'An open referral and a closed one are not separate objects yet. Both land as one service_delivery whose outcome carries the resolution, so a referral sent and never accepted is indistinguishable in shape from one that resolved. Read outcome before counting a referral as a service delivered.',
    'The needs, screening answers and social determinant assessments attached to a Unite Us case are not imported, by deliberate choice. They are health data in every meaningful sense.',
    'Case notes and the message thread between sending and receiving organizations are not imported and are never mapped to note.',
    'The referral is dated by when it was sent. If the receiving organization closes it months later, that closing date is not carried.',
  ],
};

export const FINDHELP_REFERRALS: ConnectorProfile = {
  connector: 'findhelp',
  exportName: 'Referral activity report',
  signature: ['Seeker ID', 'Referral ID', 'Program Name'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Seeker ID', 'Client ID'],
      fields: [{ to: 'roles', from: [], default: 'client' }],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Referral ID'],
      fields: [
        { to: 'person_id', from: ['Seeker ID', 'Client ID'] },
        {
          to: 'occurred_at',
          from: ['Referral Date', 'Date Created', 'Created Date'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'service_type', from: ['Category', 'Need', 'Service Tag'], default: 'referral' },
        { to: 'program_name', from: ['Program Name', 'Program'] },
        { to: 'location', from: ['Provider Name', 'Organization Name', 'Provider'] },
        { to: 'outcome', from: ['Status', 'Referral Status', 'Outcome'] },
      ],
    },
  ],
  knownGaps: [
    'An open referral and a closed one are not separate objects yet, exactly as with Unite Us. Outcome carries the resolution and is the only thing distinguishing the two.',
    'A referral is not proof a service was received. findhelp records that a seeker was connected to a program, and many connections are never taken up, so counting these as services delivered overstates what happened.',
    'Seeker-entered need descriptions and screener answers are not imported, by deliberate choice, and are never mapped to note. People disclose housing insecurity, food insecurity and immigration circumstances in that free text.',
    'Self-referrals and staff-made referrals are not distinguished, because the column naming the referrer is not mapped.',
  ],
};

export const PENELOPE_SESSIONS: ConnectorProfile = {
  connector: 'penelope',
  exportName: 'Service event report',
  signature: ['Individual ID', 'Case ID', 'Session Date'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Individual ID', 'Client ID'],
      fields: [{ to: 'roles', from: [], default: 'client' }],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Service Event ID', 'Session ID'],
      fields: [
        { to: 'person_id', from: ['Individual ID', 'Client ID'] },
        {
          to: 'occurred_at',
          from: ['Session Date', 'Service Date', 'Event Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'service_type',
          from: ['Service', 'Service Name', 'Service Event'],
          default: 'counselling_session',
        },
        { to: 'program_name', from: ['Program', 'Service File', 'Program Name'] },
        { to: 'quantity', from: ['Units', 'Duration', 'Hours'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: ['Unit', 'Unit of Measure'] },
        { to: 'location', from: ['Site', 'Location', 'Office'] },
        { to: 'outcome', from: ['Outcome', 'Result', 'Disposition'] },
        { to: 'funding_stream', from: ['Funding Source', 'Funder', 'Contract'] },
      ],
    },
  ],
  knownGaps: [
    'Session notes, clinical documentation, diagnoses and assessment instrument scores are not imported, by deliberate choice. Penelope is used for counselling and clinical case work, so this content is health information and the source system stays its only home.',
    'Nothing here is mapped to note, and no note object is emitted by this profile.',
    'Attendance is not modelled, so a booked session that the client did not attend reads the same as one that happened unless the export carries an outcome column saying otherwise.',
    'Penelope reports are assembled per agency from configured service files, so these headers are the common shape rather than a documented contract.',
  ],
};

export const CASEWORK_PROFILES: readonly ConnectorProfile[] = [
  APRICOT_SERVICE_RECORDS,
  ETO_TOUCHPOINTS,
  CASEWORTHY_SERVICES,
  CHARITYTRACKER_ASSISTANCE,
  UNITEUS_REFERRALS,
  FINDHELP_REFERRALS,
  PENELOPE_SESSIONS,
];
