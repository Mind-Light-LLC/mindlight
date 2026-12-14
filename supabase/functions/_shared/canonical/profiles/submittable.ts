import type { ConnectorProfile } from '../profile.ts';
import { spellings } from './spellings.ts';

/**
 * Submittable submissions export profile.
 *
 * Maps realistic Submittable CSV/table exports onto canonical `grant` records
 * with explicit provenance, currency normalization, date parsing, and lifecycle
 * status normalization.
 */

export const SUBMITTABLE_STATUS: Record<string, string> = {
  ...spellings({
    researching: [
      'research',
      'prospect',
      'prospecting',
      'saved',
      'tracking',
      'watching',
      'identified',
    ],
    applying: [
      'draft',
      'drafting',
      'in progress',
      'in-progress',
      'in preparation',
      'writing',
      'preparing',
    ],
    submitted: [
      'applied',
      'pending',
      'under review',
      'in review',
      'awaiting decision',
      'submitted for review',
      'received',
      'new',
    ],
    awarded: ['approved', 'accepted', 'won', 'funded', 'granted'],
    declined: ['denied', 'rejected', 'not funded', 'unsuccessful', 'turned down', 'not awarded'],
    reporting: [
      'report',
      'report due',
      'report submitted',
      'reporting due',
      'follow up',
      'follow-up',
      'follow ups',
      'follow-ups',
    ],
    closed: ['complete', 'completed', 'archived', 'withdrawn', 'abandoned', 'inactive', 'ended'],
  }),
};

export const SUBMITTABLE_SUBMISSIONS: ConnectorProfile = {
  connector: 'submittable',
  exportName: 'Submissions export',
  signature: ['Submission ID', 'Status'],
  objects: [
    {
      object: 'grant',
      externalIdFrom: ['Submission ID'],
      fields: [
        {
          to: 'funder_name',
          from: ['Funder', 'Funder Name', 'Foundation', 'Grantmaker', 'Form Name', 'Opportunity'],
        },
        {
          to: 'amount_requested',
          from: ['Amount Requested', 'Requested Amount', 'Request Amount', 'Ask Amount'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'amount_awarded',
          from: ['Amount Awarded', 'Award Amount', 'Awarded Amount'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'status',
          from: ['Status', 'Submission Status'],
          transforms: [{ kind: 'enum', values: SUBMITTABLE_STATUS }],
        },
        {
          to: 'submitted_at',
          from: ['Date Submitted', 'Submitted Date', 'Submission Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'decision_at',
          from: ['Date Responded', 'Response Date', 'Decision Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'report_due_at',
          from: ['Report Due Date', 'Follow Up Due Date', 'Deadline'],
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
          from: ['Last Updated', 'Date Updated'],
          transforms: [{ kind: 'date' }],
        },
      ],
    },
  ],
  knownGaps: [
    "Submittable is the FUNDER's portal, so a submissions export frequently has no explicit funder column. Form Name or Opportunity is used only as a fallback when Funder, Foundation, and Grantmaker are absent; rows with none are rejected rather than guessed at.",
    "The file's Organization column is deliberately not used as the funder. In Submittable that column is the APPLICANT, and reading it as the funder would make every grant look self-funded.",
    'Form responses, reviewer scores, assigned labels, and Submitter or Owner columns are kept verbatim in the residue. Staff submitters are not donors and are not emitted as person records.',
    "The canonical grant has no title field, so Submission Title, Project Name, or Category stays in the residue rather than becoming the record's name.",
    'Deadline is mapped to report_due_at only when no explicit Report Due Date or Follow Up Due Date column is present. Review the date column before confirming an import.',
    'A Submittable submission can be an application or a report on an existing award. Both land as grants; the report rows are distinguishable only by their status, not by an object of their own.',
  ],
};

export const SUBMITTABLE_PROFILES: readonly ConnectorProfile[] = [SUBMITTABLE_SUBMISSIONS];
