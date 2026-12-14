/**
 * Phil headless policy gate (Edge / Deno runtime).
 *
 * Evaluates the jurisdiction pack chain when a proposed headless action carries
 * a governed verb (`verbForAction(action.target)`), builds the canonical
 * `GovernedActionRow` whose `policy_evaluation` cites the pack chain and clause
 * versions, and reports whether the action is policy-blocked before staging.
 *
 * Pure apart from the optional `onGovernedRow` callback. No `any`. No em dashes.
 */

import {
  buildGovernedActionRow,
  type ExecutionRail,
  type GovernedActionRow,
} from '../../jurisdiction/packs/governedActionRecord.ts';
import {
  isIsoDate,
  type GovernedVerb,
  type IsoDate,
  type JurisdictionPack,
  type PackCode,
  type PolicyDecision,
} from '../../jurisdiction/packs/packTypes.ts';
import {
  evaluateActionPolicy,
  todayIso,
  verbForAction,
  type PolicyOrg,
} from '../../jurisdiction/packs/policyGate.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';

export interface HeadlessPolicyGateOptions {
  readonly nonprofitId: string;
  readonly actingUserId: string;
  readonly runId: string;
  readonly org?: PolicyOrg;
  readonly asOf?: string;
  readonly today?: string;
  readonly registry?: ReadonlyMap<PackCode, JurisdictionPack>;
  readonly onGovernedRow?: (row: GovernedActionRow) => void;
}

export interface HeadlessActionPolicyEvaluation {
  readonly verb: GovernedVerb;
  readonly decision: PolicyDecision;
  readonly governedRow: GovernedActionRow;
  readonly blocked: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readOptionalText(value: unknown): string | null | undefined {
  if (value === null) return null;
  return typeof value === 'string' ? value : undefined;
}

function resolveOrg(action: TaskActionV1, explicitOrg?: PolicyOrg): PolicyOrg {
  if (explicitOrg !== undefined) {
    return explicitOrg;
  }
  const nested = action.args.org;
  if (isRecord(nested)) {
    return {
      jurisdictionCode: readOptionalText(nested.jurisdictionCode) ?? 'US',
      state: readOptionalText(nested.state) ?? null,
    };
  }
  if ('jurisdictionCode' in action.args || 'state' in action.args) {
    return {
      jurisdictionCode: readOptionalText(action.args.jurisdictionCode) ?? null,
      state: readOptionalText(action.args.state) ?? null,
    };
  }
  return { jurisdictionCode: 'US', state: 'CA' };
}

function resolveAsOf(action: TaskActionV1, explicitAsOf?: string): IsoDate {
  if (explicitAsOf && isIsoDate(explicitAsOf)) return explicitAsOf;
  const argAsOf = action.args.asOf;
  if (isIsoDate(argAsOf)) return argAsOf;
  const contributionDate = action.args.contributionDate;
  if (isIsoDate(contributionDate)) return contributionDate;
  return todayIso();
}

function executionRailForVerb(verb: GovernedVerb): ExecutionRail {
  switch (verb) {
    case 'issue_donation_acknowledgment':
    case 'send_solicitation':
      return 'resend_email';
    default:
      return 'internal_db';
  }
}

/**
 * Evaluate the jurisdiction policy for a proposed headless action when its
 * target maps to a governed verb. Returns null when the action has no policy leg.
 */
export function evaluateHeadlessActionPolicy(
  action: TaskActionV1,
  options: HeadlessPolicyGateOptions,
): HeadlessActionPolicyEvaluation | null {
  const verb = verbForAction(action.target);
  if (!verb) return null;

  const org = resolveOrg(action, options.org);
  const asOf = resolveAsOf(action, options.asOf);
  const today = options.today && isIsoDate(options.today) ? options.today : undefined;

  const decision = evaluateActionPolicy({
    org,
    verb,
    payload: action.args,
    asOf,
    today,
    registry: options.registry,
  });

  const governedRow = buildGovernedActionRow(
    {
      nonprofitId: options.nonprofitId,
      principalType: 'internal_agent',
      principalId: options.actingUserId,
      actionVerb: verb,
      parameters: action.args,
      executionRail: executionRailForVerb(verb),
      idempotencyKey: `headless:${options.runId}:${action.stepIndex}:${action.target}`,
      sourceSystem: 'phil_headless',
      sourceRecordId: options.runId,
    },
    decision,
    {
      tier: 'single_human_amber',
      approvedBy: null,
      approvedAt: null,
    },
    null,
  );

  options.onGovernedRow?.(governedRow);

  return {
    verb,
    decision,
    governedRow,
    blocked: governedRow.policy_evaluation.blocked,
  };
}

/** Format a structured `gate_denied` log detail citing the pack and clause versions. */
export function formatPolicyDenialDetail(
  actionTarget: string,
  evaluation: HeadlessActionPolicyEvaluation,
): string {
  const { decision } = evaluation;
  const pack = decision.disabledBy ?? decision.jurisdiction ?? 'ZZ';
  const clauses =
    decision.clauses.length > 0
      ? decision.clauses.map((c) => `${c.pack}:${c.clauseId}@${c.version}`).join(',')
      : 'none';
  return `target=${actionTarget} reason=policy_blocked effect=${decision.decision} pack=${pack} clauses=${clauses}`;
}
