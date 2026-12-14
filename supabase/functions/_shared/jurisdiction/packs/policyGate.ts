/**
 * The policy gate (Edge / Deno runtime): the pack chain's answer for one action.
 *
 * `evaluatePolicy` is pure over a chain the caller already resolved. This step
 * takes the organization slice (`jurisdiction_code`, `state`), resolves the
 * chain from the registry, picks the governing clock for the verb, and evaluates.
 *
 * `VERB_FOR_ACTION` ties product action names and canonical verbs to universal
 * governed verbs. An action absent here has no statutory pack leg (`abstain` on
 * commit receipts, fail-open for human-approved workspace writes), while pack-
 * governed verbs evaluate to `'permit' | 'abstain' | 'deny'` and fail closed on
 * `'deny'`. Pure apart from the registry import. No I/O. Zero `any`.
 */

import { evaluatePolicy, type PolicyPayload } from './evaluatePolicy.ts';
import { mostSpecificCode, packChain } from './packChain.ts';
import {
  VERB_AS_OF_BASIS,
  isIsoDate,
  type GovernedVerb,
  type IsoDate,
  type JurisdictionPack,
  type PackCode,
  type PolicyDecision,
  type Requirement,
  type UsedClause,
} from './packTypes.ts';
import { JURISDICTION_PACK_REGISTRY } from './registry.ts';

/** The slice of the organization row the chain is derived from. */
export interface PolicyOrg {
  readonly jurisdictionCode: string | null | undefined;
  readonly state: string | null | undefined;
}

/** Named human override shape mirrored for commit evaluation without circular imports. */
export interface CommitPolicyOverride {
  readonly by: string;
  readonly reason: string;
  readonly at: IsoDate;
}

/** Canonical three-valued verdict stored on governed commit evaluations. */
export type PolicyVerdict = 'permit' | 'abstain' | 'deny';

/** Product actions that carry a policy leg, and the universal verb each one is. */
export const VERB_FOR_ACTION: Readonly<Record<string, GovernedVerb>> = Object.freeze({
  'donation-acknowledgment-send': 'issue_donation_acknowledgment',
  donation_acknowledgment_send: 'issue_donation_acknowledgment',
  issue_donation_acknowledgment: 'issue_donation_acknowledgment',
  send_solicitation: 'send_solicitation',
  publish_public_field: 'publish_public_field',
  run_raffle: 'run_raffle',
  file_annual_return: 'file_annual_return',
  record_gift_aid_declaration: 'record_gift_aid_declaration',
  set_public_context_enabled: 'publish_public_field',
  set_program_public_visibility: 'publish_public_field',
  set_campaign_map_visibility: 'publish_public_field',
});

/** The verb an action is governed as, or null when the action has no policy leg. */
export function verbForAction(action: string): GovernedVerb | null {
  return VERB_FOR_ACTION[action] ?? null;
}

export interface EvaluateActionPolicyInput {
  readonly org: PolicyOrg;
  readonly verb: GovernedVerb;
  readonly payload: PolicyPayload;
  /** The governing date for the verb: contribution date, send date, or fiscal year end. */
  readonly asOf: IsoDate;
  /** Drives `stale`. Defaults to asOf. */
  readonly today?: IsoDate;
  /** Test seam. Defaults to the live registry. */
  readonly registry?: ReadonlyMap<PackCode, JurisdictionPack>;
}

/** Resolve the chain from the organization row and evaluate the verb on its own clock. */
export function evaluateActionPolicy(input: EvaluateActionPolicyInput): PolicyDecision {
  const registry = input.registry ?? JURISDICTION_PACK_REGISTRY;
  const chain = packChain(
    { jurisdictionCode: input.org.jurisdictionCode, state: input.org.state },
    registry,
  );
  return evaluatePolicy(chain, input.verb, input.payload, {
    asOf: input.asOf,
    asOfBasis: VERB_AS_OF_BASIS[input.verb],
    today: input.today,
  });
}

/** Today as `YYYY-MM-DD` in UTC, the clock the gate reads when a caller has none. */
export function todayIso(now: Date = new Date()): IsoDate {
  return now.toISOString().slice(0, 10);
}

/** One line a person can act on, per unmet requirement. */
export function describeRequirement(requirement: Requirement): string {
  switch (requirement.kind) {
    case 'disclosure_text':
      return `Include this statement verbatim: "${requirement.text}"`;
    case 'registration_on_file':
      return `Have a current registration on file with ${requirement.authority}`;
    case 'content_field':
      return `Provide ${requirement.field}`;
  }
}

/** What the decision needs from a person before the action may run. Empty when nothing. */
export function describeUnmet(decision: PolicyDecision): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const requirement of decision.requirementsUnmet) {
    const line = describeRequirement(requirement);
    if (!seen.has(line)) {
      seen.add(line);
      lines.push(line);
    }
  }
  return lines;
}

/** The gaps as sentences, so an abstention says which pack has not looked at what. */
export function describeGaps(decision: PolicyDecision): string[] {
  return decision.gaps.map((gap) => {
    const where = gap.pack ?? 'no pack';
    switch (gap.reason) {
      case 'unresearched':
        return `${where} has not researched ${gap.dimension}`;
      case 'no_version_effective_at':
        return `${where}: no ${gap.detail ?? gap.dimension} rule is in force on ${decision.asOf}`;
      case 'no_clause':
        return `${where} binds nothing for ${decision.verb}`;
      case 'missing_input':
        return `the action did not carry ${gap.detail ?? 'a required input'}`;
    }
  });
}

/** Map a pack PolicyDecision onto the canonical `'permit' | 'abstain' | 'deny'` verdict. */
export function policyVerdictForDecision(decision: PolicyDecision): PolicyVerdict {
  if (decision.decision === 'refuse') return 'deny';
  if (decision.decision === 'require' && decision.requirementsUnmet.length > 0) return 'deny';
  if (decision.decision === 'abstain') return 'abstain';
  return 'permit';
}

/** Pick the governing `YYYY-MM-DD` date for a verb or workspace action from payload fields. */
export function resolveVerbEffectiveDate(
  verb: GovernedVerb | null,
  payload: PolicyPayload,
  explicitAsOf?: string | null,
  today?: IsoDate,
): IsoDate {
  if (explicitAsOf && isIsoDate(explicitAsOf)) return explicitAsOf;
  const basis = verb ? VERB_AS_OF_BASIS[verb] : 'action_date';
  const candidates =
    basis === 'contribution_date'
      ? [payload.contributionDate, payload.receivedDate, payload.donationDate, payload.asOf]
      : basis === 'fiscal_year_end'
        ? [payload.fiscalYearEnd, payload.asOf]
        : [payload.asOf];
  for (const candidate of candidates) {
    if (isIsoDate(candidate)) return candidate;
  }
  return today && isIsoDate(today) ? today : todayIso();
}

export interface CommitPolicyEvaluation {
  readonly verdict: PolicyVerdict;
  readonly effectiveDate: IsoDate;
  readonly jurisdiction: PackCode | null;
  readonly packCodes: readonly PackCode[];
  readonly chain: readonly { readonly code: PackCode; readonly version: string }[];
  readonly clauses: readonly UsedClause[];
  readonly clauseRefs: readonly string[];
  readonly governedVerb: GovernedVerb | null;
  readonly actionName: string;
  readonly decision: PolicyDecision | null;
  readonly override: CommitPolicyOverride | null;
  readonly blocked: boolean;
  readonly unmetRequirements: readonly string[];
  readonly gaps: readonly string[];
  readonly denialReason: string | null;
}

export interface EvaluateCommitPolicyInput {
  readonly org: PolicyOrg;
  readonly action: string;
  readonly capabilityKey?: string | null;
  readonly payload: PolicyPayload;
  readonly asOf?: string | null;
  readonly today?: IsoDate;
  readonly override?: CommitPolicyOverride | null;
  readonly registry?: ReadonlyMap<PackCode, JurisdictionPack>;
}

function normalizeOverride(
  override: CommitPolicyOverride | null | undefined,
): CommitPolicyOverride | null {
  if (!override) return null;
  if (!override.by.trim() || !override.reason.trim() || !isIsoDate(override.at)) return null;
  return { by: override.by.trim(), reason: override.reason.trim(), at: override.at };
}

/**
 * Evaluate a work-item or workspace commit against the organization's derived
 * jurisdiction pack chain (`US` -> `US-CA`). Pack-governed verbs evaluate their
 * statutory clauses and block on `deny` (or unoverridden `abstain`); workspace
 * verbs with no statutory pack leg record the derived pack chain with verdict
 * `'abstain'` and `blocked: false` so human-approved commits remain auditable.
 */
export function evaluateCommitPolicy(input: EvaluateCommitPolicyInput): CommitPolicyEvaluation {
  const registry = input.registry ?? JURISDICTION_PACK_REGISTRY;
  const resolvedChain = packChain(
    { jurisdictionCode: input.org.jurisdictionCode, state: input.org.state },
    registry,
  );
  const chain = resolvedChain.map((pack) => ({ code: pack.code, version: pack.version }));
  const packCodes = resolvedChain.map((pack) => pack.code);
  const jurisdiction = mostSpecificCode(resolvedChain);
  const governedVerb =
    verbForAction(input.action) ??
    (input.capabilityKey ? verbForAction(input.capabilityKey) : null);
  const effectiveDate = resolveVerbEffectiveDate(
    governedVerb,
    input.payload,
    input.asOf,
    input.today,
  );
  const override = normalizeOverride(input.override);

  if (!governedVerb) {
    return {
      verdict: 'abstain',
      effectiveDate,
      jurisdiction,
      packCodes,
      chain,
      clauses: [],
      clauseRefs: [],
      governedVerb: null,
      actionName: input.action,
      decision: null,
      override,
      blocked: false,
      unmetRequirements: [],
      gaps: [],
      denialReason: null,
    };
  }

  const decision = evaluatePolicy(resolvedChain, governedVerb, input.payload, {
    asOf: effectiveDate,
    asOfBasis: VERB_AS_OF_BASIS[governedVerb],
    today: input.today,
  });
  const verdict = policyVerdictForDecision(decision);
  const unmetRequirements = describeUnmet(decision);
  const gaps = describeGaps(decision);
  const blocked = verdict === 'deny' || (verdict === 'abstain' && override === null);
  const denialReason = !blocked
    ? null
    : decision.decision === 'refuse'
      ? `Jurisdiction policy denied ${input.action} under ${decision.disabledBy ?? decision.jurisdiction ?? 'pack'}.`
      : unmetRequirements.length > 0
        ? `Jurisdiction policy denied ${input.action} under ${decision.jurisdiction ?? 'pack'}: ${unmetRequirements.join('; ')}`
        : `Jurisdiction policy abstained on ${input.action} (${gaps.join('; ') || 'no governing pack'}) with no named override.`;

  return {
    verdict,
    effectiveDate,
    jurisdiction: decision.jurisdiction,
    packCodes,
    chain: decision.chain,
    clauses: decision.clauses,
    clauseRefs: decision.clauses.map((c) => `${c.pack}:${c.clauseId}@${c.version}`),
    governedVerb,
    actionName: input.action,
    decision,
    override,
    blocked,
    unmetRequirements,
    gaps,
    denialReason,
  };
}
