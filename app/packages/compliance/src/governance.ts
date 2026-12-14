/**
 * The governance questions Form 990 Part VI asks, answered from the
 * organization's own board records and its own attestations.
 *
 * Two disciplines run through this file.
 *
 * The IRS sets no minimum board size and no independence ratio. Part VI asks an
 * organization to REPORT those numbers, not to hit a threshold, so nothing here
 * claims a legal floor that does not exist. Where practice and state
 * incorporation statutes point one way we say so as what it is, and the finding
 * reads `at_risk` rather than `unmet`, because a two-person board is a real
 * exposure and not a violation of anything we can cite.
 *
 * The written-policy questions cannot be derived from data at all: no table
 * knows whether a conflict of interest policy exists on paper. They are answered
 * by ATTESTATION, and an attestation with no attester and no date is not one.
 * Recording who said it and when is what makes this auditable later, and it is
 * the same answer the organization would sign its name to on the return.
 */

import { AUTHORITIES } from './authorities.ts';
import { longDate, namesOf } from './format.ts';
import type { Authority, Obligation, RemedyAction } from './types.ts';

export type BoardMemberRow = {
  id: string;
  name: string;
  role: string;
  is_active: boolean | null;
  start_date: string | null;
  end_date: string | null;
  email: string | null;
};

export type PolicyKind =
  | 'conflict-of-interest'
  | 'whistleblower'
  | 'document-retention'
  | 'return-review'
  | 'compensation-review';

/** An organization's own answer, recorded with the person who gave it. */
export type PolicyAttestation = {
  policy: PolicyKind;
  /** Who said so. Display name or email. */
  attestedBy: string;
  attestedAt: string;
  /** A stored document backing the claim, when one was attached. */
  documentUrl: string | null;
};

export type GovernanceInput = {
  board: BoardMemberRow[] | null;
  /** Emails of people the organization pays, used to derive independence. */
  compensatedEmails: string[] | null;
  /** null when nobody has been asked yet. [] when asked and nothing attested. */
  attestations: PolicyAttestation[] | null;
  asOf: Date;
};

/** Board size below which most state nonprofit statutes are not satisfied. */
export const COMMON_STATE_DIRECTOR_MINIMUM = 3;

const votingMembers = (board: BoardMemberRow[]): BoardMemberRow[] =>
  board.filter((m) => m.is_active !== false);

const norm = (email: string | null): string => (email ?? '').trim().toLowerCase();

function boardSize(input: GovernanceInput): Obligation {
  const base = {
    id: 'governance.board-size',
    domain: 'governance' as const,
    title: 'Governing body',
    authority: AUTHORITIES.governingBody,
    dueAt: null,
  };

  if (!input.board || input.board.length === 0) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: 'No board members are on record, so we cannot report your governing body.',
      evidence: [],
      remedy: { action: 'review-board', label: 'Add your board members', target: 'team' },
    };
  }

  const voting = votingMembers(input.board);
  const evidence = [
    { label: 'Voting members', value: String(voting.length), source: 'team' as const },
  ];

  if (voting.length >= COMMON_STATE_DIRECTOR_MINIMUM) {
    return {
      ...base,
      status: 'met',
      severity: null,
      finding: `Your governing body has ${voting.length} voting members.`,
      evidence,
      remedy: null,
    };
  }

  return {
    ...base,
    status: 'at_risk',
    severity: 'high',
    finding: `Your governing body has ${voting.length} voting ${voting.length === 1 ? 'member' : 'members'}. The IRS sets no minimum, but most state nonprofit statutes require at least three directors, and this number is reported on the return.`,
    evidence,
    remedy: { action: 'review-board', label: 'Recruit additional directors', target: 'team' },
  };
}

function boardIndependence(input: GovernanceInput): Obligation {
  const base = {
    id: 'governance.board-independence',
    domain: 'governance' as const,
    title: 'Independent board members',
    authority: AUTHORITIES.governingBody,
    dueAt: null,
  };

  if (!input.board || input.board.length === 0 || input.compensatedEmails === null) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding:
        'Independence is measured by which directors the organization pays. We cannot match your board against your payroll yet.',
      evidence: [],
      remedy: { action: 'review-board', label: 'Complete your board records', target: 'team' },
    };
  }

  const paid = new Set(input.compensatedEmails.map((e) => norm(e)).filter(Boolean));
  const voting = votingMembers(input.board);
  const compensated = voting.filter((m) => norm(m.email) && paid.has(norm(m.email)));
  const independent = voting.length - compensated.length;
  const evidence = [
    { label: 'Voting members', value: String(voting.length), source: 'team' as const },
    { label: 'Independent', value: String(independent), source: 'team' as const },
  ];

  if (voting.length === 0) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: 'No active voting members to measure independence against.',
      evidence: [],
      remedy: { action: 'review-board', label: 'Add your board members', target: 'team' },
    };
  }

  if (independent * 2 > voting.length) {
    return {
      ...base,
      status: 'met',
      severity: null,
      finding: `${independent} of ${voting.length} voting members are independent, a majority.`,
      evidence,
      remedy: null,
    };
  }

  return {
    ...base,
    status: 'at_risk',
    severity: 'medium',
    finding: `${independent} of ${voting.length} voting members are independent. The IRS sets no ratio, but a board without an independent majority draws scrutiny on the return and from most funders.`,
    evidence: [
      ...evidence,
      { label: 'Compensated', value: namesOf(compensated.map((m) => m.name)), source: 'team' },
    ],
    remedy: { action: 'review-board', label: 'Review board composition', target: 'team' },
  };
}

function expiredTerms(input: GovernanceInput): Obligation {
  const base = {
    id: 'governance.board-terms',
    domain: 'governance' as const,
    title: 'Board records current',
    authority: AUTHORITIES.governingBody,
    dueAt: null,
  };

  if (!input.board || input.board.length === 0) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: 'No board members are on record.',
      evidence: [],
      remedy: { action: 'review-board', label: 'Add your board members', target: 'team' },
    };
  }

  const lapsed = votingMembers(input.board).filter((m) => {
    if (!m.end_date) return false;
    const at = Date.parse(m.end_date);
    return !Number.isNaN(at) && at < input.asOf.getTime();
  });
  const evidence = [
    {
      label: 'Active members checked',
      value: String(votingMembers(input.board).length),
      source: 'team' as const,
    },
  ];

  if (lapsed.length === 0) {
    return {
      ...base,
      status: 'met',
      severity: null,
      finding: 'Every active board member is inside their term.',
      evidence,
      remedy: null,
    };
  }

  return {
    ...base,
    status: 'unmet',
    severity: 'low',
    finding: `${lapsed.length} board ${lapsed.length === 1 ? 'member is' : 'members are'} still marked active with a term that ended. The count you report on the return is drawn from this list.`,
    evidence: [
      ...evidence,
      { label: 'Term ended', value: namesOf(lapsed.map((m) => m.name)), source: 'team' },
    ],
    remedy: { action: 'review-board', label: 'Update board terms', target: 'team' },
  };
}

/** The written-policy questions, each answered by the organization's own attestation. */
function attestedPolicy(
  input: GovernanceInput,
  spec: {
    policy: PolicyKind;
    id: string;
    title: string;
    authority: Authority;
    absent: string;
    action: RemedyAction;
    remedyLabel: string;
  },
): Obligation {
  const base = {
    id: spec.id,
    domain: 'governance' as const,
    title: spec.title,
    authority: spec.authority,
    dueAt: null,
  };
  const record = input.attestations?.find((a) => a.policy === spec.policy) ?? null;

  if (!record) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: spec.absent,
      evidence: [],
      remedy: { action: spec.action, label: spec.remedyLabel, target: 'settings' },
    };
  }

  const attestedAt = Date.parse(record.attestedAt);
  return {
    ...base,
    status: 'met',
    severity: null,
    finding: `${record.attestedBy} confirmed this on ${Number.isNaN(attestedAt) ? 'record' : longDate(new Date(attestedAt))}.`,
    evidence: [
      { label: 'Confirmed by', value: record.attestedBy, source: 'settings' },
      {
        label: 'Document',
        value: record.documentUrl ? 'Attached' : 'Not attached',
        source: 'settings',
      },
    ],
    remedy: record.documentUrl
      ? null
      : { action: 'attach-evidence', label: 'Attach the written policy', target: 'settings' },
  };
}

const POLICY_SPECS = [
  {
    policy: 'conflict-of-interest' as const,
    id: 'governance.conflict-of-interest',
    title: 'Conflict of interest policy',
    authority: AUTHORITIES.conflictOfInterest,
    absent:
      'The return asks whether you have a written conflict of interest policy. Nobody has answered yet.',
    action: 'record-policy' as const,
    remedyLabel: 'Confirm your conflict of interest policy',
  },
  {
    policy: 'whistleblower' as const,
    id: 'governance.whistleblower',
    title: 'Whistleblower policy',
    authority: AUTHORITIES.whistleblower,
    absent:
      'The return asks whether you have a written whistleblower policy. Nobody has answered yet.',
    action: 'record-policy' as const,
    remedyLabel: 'Confirm your whistleblower policy',
  },
  {
    policy: 'document-retention' as const,
    id: 'governance.document-retention',
    title: 'Document retention policy',
    authority: AUTHORITIES.documentRetention,
    absent:
      'The return asks whether you have a written document retention and destruction policy. Nobody has answered yet.',
    action: 'record-policy' as const,
    remedyLabel: 'Confirm your retention policy',
  },
  {
    policy: 'return-review' as const,
    id: 'governance.return-review',
    title: 'Board review of the return',
    authority: AUTHORITIES.returnReview,
    absent:
      'The return asks how your board reviews it before it is filed. Nobody has described the process yet.',
    action: 'record-policy' as const,
    remedyLabel: 'Describe your review process',
  },
  {
    policy: 'compensation-review' as const,
    id: 'governance.compensation-review',
    title: 'Executive compensation review',
    authority: AUTHORITIES.compensationReview,
    absent:
      'The return asks how executive pay is set. An independent review using comparable data, documented at the time, is what protects the decision if it is ever questioned.',
    action: 'record-policy' as const,
    remedyLabel: 'Record your compensation review',
  },
];

/** Every Part VI governance obligation. */
export function evaluateGovernance(input: GovernanceInput): Obligation[] {
  return [
    boardSize(input),
    boardIndependence(input),
    expiredTerms(input),
    ...POLICY_SPECS.map((spec) => attestedPolicy(input, spec)),
  ];
}
