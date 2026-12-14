/**
 * Whether restricted money was actually spent the way its restriction requires.
 *
 * This is the half of compliance a 990 never asks about and a funder always
 * does. The rules here are not judgement calls: a cost category either appears
 * in the award's allowed list or it does not, and a date either falls inside the
 * project period or it does not.
 *
 * Only COMMITTED allocations are judged (`approved`, `active`, `closed`). A
 * `proposed` allocation is a draft someone is still working on, and reporting
 * drafts as violations would make this surface loudest at exactly the moment a
 * finance lead is using the product correctly.
 *
 * Findings aggregate by RULE, not by row. One line reading "3 awards have
 * allocations charging a category the agreement does not list" is actionable;
 * twelve near-identical rows are a list nobody reads. Net-asset classification
 * lives next door in `fundClassification`.
 */

import { AUTHORITIES } from './authorities.ts';
import { dayOf, hasEvidence, namesOf } from './format.ts';
import type { Authority, Evidence, FindingSeverity, Obligation, Remedy } from './types.ts';

export type GrantRow = {
  id: string;
  funder_name: string;
  grant_name: string | null;
  amount_requested: number | null;
  allowed_cost_categories: string[] | null;
  project_period_start: string | null;
  project_period_end: string | null;
};

export type AllocationRow = {
  id: string;
  grant_id: string;
  allocated_amount: number;
  cost_category: string | null;
  cost_categories: string[] | null;
  time_window_start: string | null;
  time_window_end: string | null;
  /** 'proposed' | 'approved' | 'active' | 'closed' | 'rejected'. */
  status: string;
  evidence: unknown;
  restriction_basis: string | null;
};

export type RestrictedFundsInput = {
  grants: GrantRow[] | null;
  allocations: AllocationRow[] | null;
  asOf: Date;
};

/** Allocation states that have actually committed money against an award. */
const COMMITTED = new Set(['approved', 'active', 'closed']);

const grantLabel = (g: GrantRow): string => g.grant_name || g.funder_name;

type Pair = { allocation: AllocationRow; grant: GrantRow };

/** Committed allocations paired with the award they draw on. */
function committedPairs(input: RestrictedFundsInput): Pair[] {
  if (!input.allocations || !input.grants) return [];
  const byId = new Map(input.grants.map((g) => [g.id, g]));
  const pairs: Pair[] = [];
  for (const allocation of input.allocations) {
    if (!COMMITTED.has(allocation.status)) continue;
    const grant = byId.get(allocation.grant_id);
    if (grant) pairs.push({ allocation, grant });
  }
  return pairs;
}

/**
 * Turns a rule's result into an obligation. `checked` is what we were able to
 * look at: zero means the rule found nothing to judge, which is `unknown` and
 * never a pass. That branch is the whole reason this helper exists, because it
 * is the one every hand-written rule forgets.
 */
function ruleOutcome(args: {
  id: string;
  title: string;
  authority: Authority;
  severity: FindingSeverity;
  offenders: string[];
  checked: number;
  clean: string;
  fail: (offenders: string[]) => string;
  nothingToCheck: string;
  remedy: Remedy;
  evidenceLabel: string;
}): Obligation {
  const base = {
    id: args.id,
    domain: 'restricted-funds' as const,
    title: args.title,
    authority: args.authority,
    dueAt: null,
  };

  if (args.checked === 0) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: args.nothingToCheck,
      evidence: [],
      remedy: args.remedy,
    };
  }

  const evidence: Evidence[] = [
    { label: args.evidenceLabel, value: String(args.checked), source: 'grants' },
  ];

  if (args.offenders.length === 0) {
    return { ...base, status: 'met', severity: null, finding: args.clean, evidence, remedy: null };
  }

  return {
    ...base,
    status: 'unmet',
    severity: args.severity,
    finding: args.fail(args.offenders),
    evidence: [
      ...evidence,
      { label: 'Needs review', value: namesOf(args.offenders), source: 'grants' },
    ],
    remedy: args.remedy,
  };
}

function costConformity(input: RestrictedFundsInput): Obligation {
  const pairs = committedPairs(input).filter(
    (p) => (p.grant.allowed_cost_categories?.length ?? 0) > 0,
  );
  const offenders: string[] = [];
  for (const { allocation, grant } of pairs) {
    const allowed = new Set(grant.allowed_cost_categories ?? []);
    const used = [allocation.cost_category, ...(allocation.cost_categories ?? [])].filter(
      (c): c is string => typeof c === 'string' && c.length > 0,
    );
    if (used.length === 0) continue;
    if (used.some((c) => !allowed.has(c))) offenders.push(grantLabel(grant));
  }

  return ruleOutcome({
    id: 'restricted-funds.cost-conformity',
    title: 'Award money spent on categories the award allows',
    authority: AUTHORITIES.grantAgreementTerms,
    severity: 'high',
    offenders: [...new Set(offenders)],
    checked: pairs.length,
    clean: 'Every committed allocation charges a cost category its award allows.',
    fail: (o) =>
      `${o.length} ${o.length === 1 ? 'award has an allocation' : 'awards have allocations'} charging a cost category the agreement does not list.`,
    nothingToCheck:
      'No committed allocations sit against awards that list allowed cost categories, so there is nothing to check yet.',
    remedy: {
      action: 'review-allocation',
      label: 'Review the flagged allocations',
      target: 'grants',
    },
    evidenceLabel: 'Committed allocations checked',
  });
}

function periodConformity(input: RestrictedFundsInput): Obligation {
  const pairs = committedPairs(input).filter(
    (p) => p.grant.project_period_start || p.grant.project_period_end,
  );
  const offenders: string[] = [];
  for (const { allocation, grant } of pairs) {
    const from = dayOf(grant.project_period_start);
    const to = dayOf(grant.project_period_end);
    const start = dayOf(allocation.time_window_start);
    const end = dayOf(allocation.time_window_end);
    const before = from !== null && start !== null && start < from;
    const after = to !== null && end !== null && end > to;
    if (before || after) offenders.push(grantLabel(grant));
  }

  return ruleOutcome({
    id: 'restricted-funds.period-conformity',
    title: 'Award money spent inside the project period',
    authority: AUTHORITIES.grantAgreementTerms,
    severity: 'high',
    offenders: [...new Set(offenders)],
    checked: pairs.length,
    clean: 'Every committed allocation falls inside its award project period.',
    fail: (o) =>
      `${o.length} ${o.length === 1 ? 'award has spending' : 'awards have spending'} dated outside the project period the agreement defines.`,
    nothingToCheck:
      'No committed allocations sit against awards with a project period on file, so there is nothing to check yet.',
    remedy: {
      action: 'review-allocation',
      label: 'Correct the allocation dates',
      target: 'grants',
    },
    evidenceLabel: 'Committed allocations checked',
  });
}

function substantiation(input: RestrictedFundsInput): Obligation {
  const pairs = committedPairs(input);
  const offenders = [
    ...new Set(
      pairs.filter((p) => !hasEvidence(p.allocation.evidence)).map((p) => grantLabel(p.grant)),
    ),
  ];

  return ruleOutcome({
    id: 'restricted-funds.substantiation',
    title: 'Every charge backed by evidence',
    authority: AUTHORITIES.costSubstantiation,
    severity: 'medium',
    offenders,
    checked: pairs.length,
    clean: 'Every committed allocation carries evidence behind it.',
    fail: (o) =>
      `${o.length} ${o.length === 1 ? 'award has a committed allocation' : 'awards have committed allocations'} with nothing attached to support the charge.`,
    nothingToCheck: 'No committed allocations yet, so there is nothing to substantiate.',
    remedy: { action: 'attach-evidence', label: 'Attach supporting records', target: 'grants' },
    evidenceLabel: 'Committed allocations checked',
  });
}

function awardCapacity(input: RestrictedFundsInput): Obligation {
  const pairs = committedPairs(input).filter((p) => (p.grant.amount_requested ?? 0) > 0);
  const totals = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const { allocation, grant } of pairs) {
    totals.set(grant.id, (totals.get(grant.id) ?? 0) + Number(allocation.allocated_amount || 0));
    labels.set(grant.id, grantLabel(grant));
  }
  const offenders: string[] = [];
  for (const { grant } of pairs) {
    if ((totals.get(grant.id) ?? 0) > Number(grant.amount_requested)) {
      offenders.push(labels.get(grant.id) ?? grantLabel(grant));
    }
  }

  return ruleOutcome({
    id: 'restricted-funds.award-capacity',
    title: 'Allocations stay inside the award',
    authority: AUTHORITIES.grantAgreementTerms,
    severity: 'high',
    offenders: [...new Set(offenders)],
    checked: totals.size,
    clean: 'No award has more allocated against it than it granted.',
    fail: (o) =>
      `${o.length} ${o.length === 1 ? 'award has' : 'awards have'} more money allocated against it than the award provides.`,
    nothingToCheck: 'No committed allocations sit against awards with an amount on file.',
    remedy: { action: 'review-allocation', label: 'Rebalance the allocations', target: 'grants' },
    evidenceLabel: 'Awards checked',
  });
}

/** Every award-spending obligation. */
export function evaluateRestrictedFunds(input: RestrictedFundsInput): Obligation[] {
  return [
    costConformity(input),
    periodConformity(input),
    substantiation(input),
    awardCapacity(input),
  ];
}
