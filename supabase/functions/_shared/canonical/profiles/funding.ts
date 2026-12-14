import type { ConnectorProfile } from '../profile.ts';
import { spellings } from './spellings.ts';
import {
  CONSTANT_CONTACT_CAMPAIGN_RESULTS,
  CONSTANT_CONTACT_CONTACTS,
  MAILCHIMP_AUDIENCE,
  MAILCHIMP_CAMPAIGN_PERFORMANCE,
} from './funding-marketing.ts';
import { SUBMITTABLE_SUBMISSIONS } from './submittable.ts';

// Re-exported so every consumer keeps importing these from the family module.
export {
  CONSTANT_CONTACT_CAMPAIGN_RESULTS,
  CONSTANT_CONTACT_CONTACTS,
  MAILCHIMP_AUDIENCE,
  MAILCHIMP_CAMPAIGN_PERFORMANCE,
  SUBMITTABLE_SUBMISSIONS,
};

/**
 * Grants and email marketing: the two families that describe a relationship
 * over time rather than a single transaction.
 *
 * ── Why grants are their own problem ─────────────────────────────────────────
 *
 * An auction export is a row of money that already moved. A grant export is a
 * row about money that MIGHT move, and the whole value of importing it is the
 * forecast. That makes two fields load-bearing in a way they never are on the
 * donation side:
 *
 *   `status` is a lifecycle, and every one of these five tools spells it
 *   differently. Instrumentl says Stage, Fluxx says State, Foundant says
 *   Request Status, Submittable says Status. Inside those columns the same
 *   moment is called "Accepted" by Submittable, "Approved" by Foundant,
 *   "Granted" by Fluxx and "Awarded" by Instrumentl. All four are canonical
 *   `awarded`. A pipeline board that shows four columns for one stage is not a
 *   cosmetic problem: it is why nobody trusts an imported grant pipeline.
 *
 *   `amount_requested` and `amount_awarded` are DIFFERENT NUMBERS and most of
 *   these exports carry both. Mapping only one is the common real-world defect
 *   here, and it is silent: take only the requested figure and every awarded
 *   grant reads at its ask, take only the awarded figure and every open
 *   application reads as zero. Both readings produce a forecast that looks
 *   plausible and is wrong. Every grant profile below maps both.
 *
 * ── Why Candid is not a grant ────────────────────────────────────────────────
 *
 * Candid's Foundation Directory is funder RESEARCH. A saved list is a set of
 * foundations somebody thought were worth a look, and none of them has been
 * applied to. Turning those rows into `grant` records would put fictitious
 * pipeline into forecasting: rows with no ask, no submission date and no
 * decision, sitting in the same table as real applications. So Candid maps to
 * `organization` with kind `funder`, and the profile says so in `knownGaps`.
 * A prospect is not a grant.
 *
 * ── Marketing ────────────────────────────────────────────────────────────────
 *
 * Mailchimp and Constant Contact each emit two shapes: a contact list (people)
 * and a campaign report (touches). `engagement.channel` is `email` for all four
 * profiles below, filled by default rather than read from a column, because the
 * file states it by existing. `engagement.occurred_at` is required, so a report
 * with no send date produces no engagement at all rather than an undated one.
 *
 * These column lists are written from each vendor's documented export. That is
 * the honest starting point, not the finished answer: until a real file from a
 * real org runs through one, its header list is a claim, and each profile's
 * `knownGaps` names the parts we already know are shaky.
 */

/**
 * Invert "canonical value -> the words vendors use for it" into the flat map a
 * `{kind:'enum'}` transform wants. Written this way round because that is the
 * direction a reader checks it in, and because the canonical value is then
 * guaranteed to map to itself, which a hand-written flat map keeps forgetting.
 *
 * Lookup in `applyTransforms` lowercases and trims but does NOT strip
 * punctuation, so hyphenated and spaced variants are both listed where a vendor
 * might write either. Anything unlisted falls through unchanged, which is why
 * a status a profile has never seen shows up verbatim instead of being coerced.
 */

/** The words the whole sector shares. Vendor maps below extend, never replace. */
const LIFECYCLE: Record<string, string> = spellings({
  researching: [
    'research',
    'prospect',
    'prospecting',
    'saved',
    'tracking',
    'watching',
    'identified',
  ],
  applying: ['draft', 'drafting', 'in progress', 'in preparation', 'writing', 'preparing'],
  submitted: [
    'applied',
    'pending',
    'under review',
    'in review',
    'awaiting decision',
    'submitted for review',
  ],
  awarded: ['approved', 'accepted', 'won', 'funded', 'granted'],
  declined: ['denied', 'rejected', 'not funded', 'unsuccessful', 'turned down', 'not awarded'],
  reporting: ['report due', 'reporting due', 'follow up', 'follow-up', 'follow ups', 'follow-ups'],
  closed: ['complete', 'completed', 'archived', 'withdrawn', 'abandoned', 'inactive', 'ended'],
});

const INSTRUMENTL_STAGES: Record<string, string> = {
  ...LIFECYCLE,
  'not a fit': 'closed',
  'not a good fit': 'closed',
  'no longer a fit': 'closed',
  'to review': 'researching',
};

const FOUNDANT_STATUS: Record<string, string> = {
  ...LIFECYCLE,
  discarded: 'closed',
  'follow up submitted': 'reporting',
  'follow ups pending': 'reporting',
  'awaiting follow up': 'reporting',
};

const FLUXX_STATE: Record<string, string> = {
  ...LIFECYCLE,
  'new request': 'applying',
  loi: 'submitted',
  'letter of inquiry': 'submitted',
  'loi submitted': 'submitted',
  'full proposal': 'submitted',
  'payment pending': 'awarded',
  'grant active': 'awarded',
};

/* ── Grants ──────────────────────────────────────────────────────────────── */

export const INSTRUMENTL_TRACKER: ConnectorProfile = {
  connector: 'instrumentl',
  exportName: 'Grant tracker export',
  signature: ['Opportunity Name', 'Funder', 'Stage'],
  objects: [
    {
      object: 'grant',
      externalIdFrom: ['Opportunity ID', 'Grant ID', 'Tracker ID'],
      fields: [
        { to: 'funder_name', from: ['Funder', 'Funder Name', 'Foundation Name', 'Grantmaker'] },
        {
          to: 'amount_requested',
          from: ['Amount Requested', 'Requested Amount', 'Request Amount', 'Ask Amount'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'amount_awarded',
          from: ['Amount Awarded', 'Awarded Amount', 'Award Amount', 'Amount Received'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'status',
          from: ['Stage', 'Tracker Stage', 'Status'],
          transforms: [{ kind: 'enum', values: INSTRUMENTL_STAGES }],
        },
        {
          to: 'submitted_at',
          from: ['Submitted Date', 'Date Submitted', 'Application Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'decision_at',
          from: ['Decision Date', 'Award Date', 'Notification Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'report_due_at',
          from: ['Report Due Date', 'Next Report Due', 'Reporting Deadline'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'period_start',
          from: ['Grant Period Start', 'Award Start Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'period_end',
          from: ['Grant Period End', 'Award End Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'source_updated_at',
          from: ['Last Updated', 'Updated At', 'Last Modified'],
          transforms: [{ kind: 'date' }],
        },
      ],
    },
  ],
  knownGaps: [
    'The application deadline is deliberately NOT read as the submitted date. In Instrumentl a deadline is a property of the opportunity and exists long before anyone applies, so treating it as a submission would date every researched grant as if it had been sent.',
    "The canonical grant has no title field, so Opportunity Name is preserved verbatim in the residue rather than becoming the record's name. A grant is identified by its funder here, which reads oddly for an org holding three grants from the same foundation.",
    'Funder match scores, saved searches, and the 990 detail Instrumentl shows alongside an opportunity are kept verbatim in the residue. The canonical grant has no field for a match score.',
    'The funder is carried as funder_name only. No organization record is created here, so a foundation that also appears in an imported Candid list will not link to this grant automatically.',
    'Instrumentl tracker stages are configurable per organization. A renamed stage falls through as its own literal rather than being coerced onto the nearest canonical value, so it will be visible as an unknown status instead of silently wrong.',
  ],
};

export const FOUNDANT_REQUESTS: ConnectorProfile = {
  connector: 'foundant',
  exportName: 'Applications and awards export',
  signature: ['Request ID', 'Request Status', 'Amount Requested'],
  objects: [
    {
      object: 'grant',
      externalIdFrom: ['Request ID', 'Application ID'],
      fields: [
        {
          to: 'funder_name',
          from: ['Foundation', 'Foundation Name', 'Funder', 'Funder Name', 'Grantmaker'],
        },
        {
          to: 'amount_requested',
          from: ['Amount Requested', 'Requested Amount', 'Request Amount'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'amount_awarded',
          from: ['Amount Awarded', 'Approved Amount', 'Award Amount', 'Awarded Amount'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'status',
          from: ['Request Status', 'Status', 'Stage'],
          transforms: [{ kind: 'enum', values: FOUNDANT_STATUS }],
        },
        {
          to: 'submitted_at',
          from: ['Submitted Date', 'Date Submitted', 'Application Submitted Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'decision_at',
          from: ['Decision Date', 'Approved Date', 'Award Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'report_due_at',
          from: ['Follow Up Due Date', 'Report Due Date', 'Follow Ups Due Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'period_start',
          from: ['Grant Period Start', 'Award Start Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'period_end',
          from: ['Grant Period End', 'Award End Date'],
          transforms: [{ kind: 'date' }],
        },
      ],
    },
  ],
  knownGaps: [
    'Foundant calls a reporting obligation a Follow Up, and one award can carry several with different due dates. Only the next one is imported, into report_due_at, because the canonical grant has a single report deadline.',
    'Foundant is configured per community foundation, so the export is built from a saved report and its headers vary by installation. The signature keys on the stock Request ID, Request Status and Amount Requested columns; a heavily customised report will fall through to inference.',
    'Payment and instalment schedules against an award are not imported. A grant paid in three tranches reads as one awarded amount.',
    "The canonical grant has no title field, so the project name stays in the residue rather than becoming the record's name.",
    'The funder is carried as funder_name only; no organization record is created from this export.',
  ],
};

export const FLUXX_GRANTEE_RECORDS: ConnectorProfile = {
  connector: 'fluxx',
  exportName: 'Grantee portal records export',
  signature: ['Request ID', 'State', 'Amount Requested'],
  objects: [
    {
      object: 'grant',
      externalIdFrom: ['Request ID', 'Grant ID'],
      fields: [
        { to: 'funder_name', from: ['Grantmaker', 'Funder', 'Foundation', 'Funder Name'] },
        {
          to: 'amount_requested',
          from: ['Amount Requested', 'Request Amount', 'Requested Amount'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'amount_awarded',
          from: ['Amount Awarded', 'Amount Recommended', 'Grant Amount', 'Awarded Amount'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'status',
          from: ['State', 'Status', 'Request Status'],
          transforms: [{ kind: 'enum', values: FLUXX_STATE }],
        },
        {
          to: 'submitted_at',
          from: ['Submitted At', 'Date Submitted', 'Submitted Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'decision_at',
          from: ['Decision Date', 'Board Decision Date', 'Granted At'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'report_due_at',
          from: ['Report Due Date', 'Next Report Due'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'period_start',
          from: ['Grant Begins', 'Grant Period Start', 'Grant Start Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'period_end',
          from: ['Grant Ends', 'Grant Period End', 'Grant End Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'source_updated_at',
          from: ['Updated At', 'Last Updated'],
          transforms: [{ kind: 'date' }],
        },
      ],
    },
  ],
  knownGaps: [
    'Fluxx is configured per grantmaker, down to the workflow states themselves, so this is the least portable profile in this file. Two foundations running Fluxx can emit different column names for the same field and different state names for the same moment. Unlisted states fall through verbatim rather than being forced onto a canonical value.',
    'Amount Recommended is read as the awarded amount. In most Fluxx installations that is the board-recommended figure and it becomes the award, but where a foundation distinguishes recommended from executed the executed figure is the one this misses.',
    'The LOI and full proposal stages of a two-step process both land as canonical submitted. The model has one submission per grant, so a request that was invited to full proposal reads the same as one that went straight in.',
    'Payments, budget lines, and uploaded documents from the grantee portal are not imported.',
    "The canonical grant has no title field, so the program or project name stays in the residue rather than becoming the record's name.",
  ],
};

export const CANDID_FUNDER_LIST: ConnectorProfile = {
  connector: 'candid',
  exportName: 'Saved funder list export',
  signature: ['Grantmaker Name', 'EIN', 'Total Giving'],
  objects: [
    {
      object: 'organization',
      externalIdFrom: ['Grantmaker ID', 'EIN', 'Organization ID'],
      fields: [
        { to: 'name', from: ['Grantmaker Name', 'Funder Name', 'Organization Name', 'Name'] },
        { to: 'ein', from: ['EIN', 'Tax ID', 'FEIN'] },
        { to: 'kind', from: [], default: 'funder' },
        { to: 'email', from: ['Contact Email', 'Email', 'Email Address'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State', 'State/Province'] },
      ],
    },
  ],
  knownGaps: [
    'A saved funder list is research, not a pipeline, so every row becomes an organization with kind funder and NOT a grant. A prospect is not a grant: it has no ask, no submission date and no decision, and creating grant records from a research list would put money nobody has asked for into the forecast.',
    'Total giving, grant range, giving priorities, geographic focus, application deadlines, 990 financials, and trustee names are kept verbatim in the residue. The canonical organization carries identity and location only.',
    'When the export has no Candid grantmaker id the EIN becomes the external id, so a funder with neither gets a synthesized id and a corrected re-export will create a second record rather than updating the first.',
    'Candid licenses this data. What the import stores is a copy of a list the organization already pays for, and it is not redistributable.',
  ],
};

export const FUNDING_PROFILES: readonly ConnectorProfile[] = [
  INSTRUMENTL_TRACKER,
  SUBMITTABLE_SUBMISSIONS,
  FOUNDANT_REQUESTS,
  FLUXX_GRANTEE_RECORDS,
  CANDID_FUNDER_LIST,
  MAILCHIMP_AUDIENCE,
  MAILCHIMP_CAMPAIGN_PERFORMANCE,
  CONSTANT_CONTACT_CONTACTS,
  CONSTANT_CONTACT_CAMPAIGN_RESULTS,
];
