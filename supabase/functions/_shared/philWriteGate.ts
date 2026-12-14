/**
 * The Phil write gate (Edge / Deno runtime): ONE place every Phil write passes.
 *
 * Before this module the eight Phil write actions authorized on membership
 * alone (`userCanAccessNonprofit`: any active team row, org owner, or platform
 * admin). Capability level and approval authority were both modelled and both
 * unconsulted on the server: `actionWriteLevel` had no edge caller, and the
 * `operator_role` ladder was reachable only from the work-item handlers. A
 * viewer could submit a grant, edit the mission ledger, or stamp an approval.
 *
 * The gate composes the three boundaries that already existed separately:
 *
 *   1. CAPABILITY   `actionWriteLevel(action)` -> auto | approve | confirm | none.
 *                   Fails closed: an action absent from the manifest is denied,
 *                   so a new write cannot ship ungoverned by omission.
 *   2. JURISDICTION the operator-role floor the level demands, resolved via the
 *                   check-clean `effectiveOperatorRole` (explicit override, else
 *                   the legacy-role map) and ranked by `OPERATOR_ROLE_RANK`.
 *   3. GOVERNANCE   the workspace autonomy ceiling, consulted for a MODEL actor
 *                   only. A human is bounded by their role; the model is bounded
 *                   by role AND by the leash the workspace set on it.
 *   4. POLICY       the jurisdiction pack chain's answer for the verb, when the
 *                   caller evaluated one (`evaluateActionPolicy`). Refuse denies
 *                   everyone. Abstain denies the model and lets a human proceed
 *                   only with a named override, itself an assertion. Require
 *                   passes only when every requirement is met in the payload.
 *                   Nobody is refused entry: the human path stays open, recorded.
 *
 * The composed rule is `min(capability grant, autonomy ceiling, role floor,
 * policy)`. No input can widen a grant; every gate can only subtract.
 *
 * ACCESS PARITY, deliberate: the membership loader mirrors the THREE legs of
 * `userCanAccessNonprofit` (team row, org owner by `nonprofits.owner_id`,
 * platform admin), so nobody who can pass the existing access check is denied
 * by the gate's loader itself; only the role floor and autonomy ceiling can
 * deny. The org owner resolves as `owner`, a platform admin as `admin`.
 *
 * Imports only the narrow check-clean modules (`philOperatorRoleRank`,
 * `philApproverResolverShared`), NOT `philEnterprise`, mirroring the resolver's
 * own reasoning. Pure policy is exported separately from the DB entry points so
 * the decision table is unit-testable with no client. No `any`. No em dashes.
 */

import { actionWriteLevel, type PhilWriteLevel } from './philCapabilityManifest.ts';
import {
  autonomyAllowsModelCommit,
  DEFAULT_PHIL_AUTONOMY_LEVEL,
  type PhilAutonomyLevel,
} from './philAutonomyPolicy.ts';
import { effectiveOperatorRole, type TeamMemberRow } from './philApproverResolverShared.ts';
import { OPERATOR_ROLE_RANK } from './philOperatorRoleRank.ts';
import { MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE } from './philAccess.ts';
import type { PolicyOverride } from './jurisdiction/packs/governedActionRecord.ts';
import type { PolicyPayload } from './jurisdiction/packs/evaluatePolicy.ts';
import type {
  IsoDate,
  JurisdictionPack,
  PackCode,
  PolicyDecision,
} from './jurisdiction/packs/packTypes.ts';
import {
  evaluateActionPolicy,
  resolveVerbEffectiveDate,
  verbForAction,
  type PolicyOrg,
} from './jurisdiction/packs/policyGate.ts';

/** Who is asking. A human clicking in the product, or the model acting for them. */
export type PhilWriteActor = 'human' | 'model';

/** The operator-role vocabulary the floor is expressed in. */
export type PhilOperatorRole = 'viewer' | 'operator' | 'approver' | 'admin' | 'owner';

/**
 * When true, a HUMAN invoking a `confirm`-level action must hold `approver` or
 * above, matching the model floor and `phil_work_items` RLS. Kept as a named
 * constant for `roleFloorForLevel` and the floor test suite.
 */
export const ENFORCE_APPROVER_FLOOR_FOR_HUMANS = true;

/** The true role floor each capability level demands, before any transition. */
const TRUE_ROLE_FLOOR: Record<PhilWriteLevel, PhilOperatorRole> = {
  auto: 'operator',
  approve: 'operator',
  confirm: 'approver',
  // Unreachable: a `none` action is denied at gate 1 and never reaches the floor.
  none: 'owner',
};

/** The narrow membership slice the decision reads. A real team row satisfies it. */
export interface PhilWriteMembership {
  role?: string | null;
  operator_role?: string | null;
}

export type PhilWriteDenialReason =
  | 'unmapped_action'
  | 'below_role_floor'
  | 'autonomy_forbids_model_commit'
  | 'policy_refuses'
  | 'policy_abstains'
  | 'policy_requirements_unmet';

export interface PhilWriteDecision {
  allowed: boolean;
  action: string;
  actor: PhilWriteActor;
  level: PhilWriteLevel;
  requiredRole: PhilOperatorRole;
  effectiveRole: string;
  reason: PhilWriteDenialReason | null;
  /** Client-safe denial text. Empty when allowed. Never leaks ids or internals. */
  message: string;
  /** The pack chain's answer, when one was evaluated, so a caller can record it. */
  policy: PolicyDecision | null;
}

/**
 * The role floor actually enforced for this level and actor. The model always
 * takes the true floor; a human takes it too once the transition constant flips.
 */
export function roleFloorForLevel(level: PhilWriteLevel, actor: PhilWriteActor): PhilOperatorRole {
  const floor = TRUE_ROLE_FLOOR[level];
  if (actor === 'model') return floor;
  if (floor === 'approver' && !ENFORCE_APPROVER_FLOOR_FOR_HUMANS) return 'operator';
  return floor;
}

/** Adapt the narrow slice to the resolver's row shape (it reads only these two). */
const toResolverRow = (membership: PhilWriteMembership): TeamMemberRow => ({
  id: '',
  profile_id: null,
  role: membership.role ?? null,
  operator_role: membership.operator_role ?? null,
  status: null,
  job_title: null,
  full_name: null,
  first_name: null,
});

/** Rank comparison over the shared ladder. An unknown role ranks lowest (0). */
function meetsFloor(role: string, floor: PhilOperatorRole): boolean {
  return (OPERATOR_ROLE_RANK[role.toLowerCase()] ?? 0) >= (OPERATOR_ROLE_RANK[floor] ?? 0);
}

/**
 * The whole decision table, pure. Takes an already-loaded membership row so the
 * policy can be exercised exhaustively in tests without a database.
 *
 * Order matters: capability first (an ungoverned action is denied before any
 * role is even considered), then jurisdiction, then the model leash. Each gate
 * subtracts; none can restore what an earlier one removed.
 */
export function decidePhilWrite(input: {
  action: string;
  actor: PhilWriteActor;
  membership: PhilWriteMembership;
  autonomy?: PhilAutonomyLevel;
  /** The jurisdiction pack chain's answer, from `evaluateActionPolicy`. Null when none. */
  policy?: PolicyDecision | null;
  /** A named human proceeding where the packs abstained. Recorded by the caller. */
  policyOverride?: PolicyOverride | null;
}): PhilWriteDecision {
  const { action, actor, membership } = input;
  const policy = input.policy ?? null;
  const autonomy = input.autonomy ?? DEFAULT_PHIL_AUTONOMY_LEVEL;
  const level = actionWriteLevel(action);
  const effectiveRole = effectiveOperatorRole(toResolverRow(membership));
  const requiredRole = roleFloorForLevel(level, actor);

  const base = { action, actor, level, requiredRole, effectiveRole, policy };

  // (1) CAPABILITY. Fails closed on anything the manifest does not grant.
  if (level === 'none') {
    return {
      ...base,
      allowed: false,
      reason: 'unmapped_action',
      message: 'Phil is not permitted to perform this action in this workspace.',
    };
  }

  // (2) JURISDICTION. The person's authority, override first, then role map.
  if (!meetsFloor(effectiveRole, requiredRole)) {
    return {
      ...base,
      allowed: false,
      reason: 'below_role_floor',
      message: 'Your role does not allow this action. Ask a workspace approver.',
    };
  }

  // (3) GOVERNANCE OVER THE MODEL. A human who cleared (2) is done; the model
  // must additionally sit inside the workspace autonomy ceiling.
  if (actor === 'model' && !autonomyAllowsModelCommit(autonomy, level)) {
    return {
      ...base,
      allowed: false,
      reason: 'autonomy_forbids_model_commit',
      message: 'This change needs your approval before Phil can make it.',
    };
  }

  // (4) POLICY. What the packs say about this verb, on the date that governs it.
  const policyDenial = policy ? policyGate(policy, actor, input.policyOverride ?? null) : null;
  if (policyDenial) return { ...base, allowed: false, ...policyDenial };

  return { ...base, allowed: true, reason: null, message: '' };
}

/**
 * The policy leg's decision table, pure. Refuse denies everyone. Abstain denies
 * the model and denies a human without a named override. Require denies until
 * every requirement is in the payload; the message names how many are missing.
 */
export function policyGate(
  policy: PolicyDecision,
  actor: PhilWriteActor,
  override: PolicyOverride | null,
): { reason: PhilWriteDenialReason; message: string } | null {
  if (policy.decision === 'refuse') {
    return {
      reason: 'policy_refuses',
      message: 'The rules of this jurisdiction do not allow this action.',
    };
  }
  if (policy.decision === 'abstain') {
    if (actor === 'human' && override !== null && override.by.trim() && override.reason.trim()) {
      return null;
    }
    return {
      reason: 'policy_abstains',
      message:
        actor === 'model'
          ? 'Phil cannot vouch for this action under the rules it knows. A person can proceed on their own authority.'
          : 'We cannot vouch for this action under the rules we know. You can proceed on your own authority, and we will record that.',
    };
  }
  if (policy.decision === 'require' && policy.requirementsUnmet.length > 0) {
    const n = policy.requirementsUnmet.length;
    return {
      reason: 'policy_requirements_unmet',
      message: `This action needs ${n} more item${n === 1 ? '' : 's'} before it can run in this jurisdiction.`,
    };
  }
  return null;
}

// ─── The DB-touching entry points ───────────────────────────────────────────

/**
 * Narrow structural slice of the supabase-js chain the loader uses, so tests
 * inject a fake with no cast (same pattern as philAccess.ts). A real
 * SupabaseClient is assignable.
 */
interface GateFilterBuilder {
  eq(column: string, value: string): GateFilterBuilder;
  limit(count: number): PromiseLike<{
    data: Array<Record<string, unknown>> | null;
    error: { message?: string } | null;
  }>;
  maybeSingle(): PromiseLike<{
    data: Record<string, unknown> | null;
    error: { message?: string } | null;
  }>;
}

export interface GateClient {
  from(table: string): { select(columns: string): GateFilterBuilder };
}

/**
 * Load the authority-bearing membership for a write. Mirrors the three legs of
 * `userCanAccessNonprofit`, in AUTHORITY order rather than lookup order: the
 * org owner outranks a stray low-rank team row for the same person, so the
 * owner leg is consulted first. Throws the access-denied message when no leg
 * matches, and the shared retryable 503 message when a leg's QUERY failed and
 * no later leg produced a definitive yes (an infra fault must never read as a
 * denial, and never as a grant either).
 */
export async function loadWriteMembership(
  client: GateClient,
  nonprofitId: string,
  userId: string,
): Promise<PhilWriteMembership> {
  let lookupFailed = false;

  const owner = await client
    .from('nonprofits')
    .select('owner_id')
    .eq('id', nonprofitId)
    .maybeSingle();
  if (owner.error) lookupFailed = true;
  else if (owner.data?.owner_id === userId) return { role: 'owner', operator_role: null };

  const team = await client
    .from('nonprofit_team')
    .select('role, operator_role')
    .eq('nonprofit_id', nonprofitId)
    .eq('profile_id', userId)
    .eq('status', 'active')
    .limit(1);
  if (team.error) lookupFailed = true;
  else if (team.data?.[0]) {
    return {
      role: (team.data[0].role as string | null) ?? null,
      operator_role: (team.data[0].operator_role as string | null) ?? null,
    };
  }

  const profile = await client.from('profiles').select('user_type').eq('id', userId).maybeSingle();
  if (profile.error) lookupFailed = true;
  else if (profile.data?.user_type === 'platform_admin') {
    return { role: 'admin', operator_role: null };
  }

  if (lookupFailed) throw new Error(MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE);
  throw new Error('You do not have access to this nonprofit workspace');
}

/** Injectable membership loader so callers and tests share one seam. */
export type PhilWriteMembershipLoader = (
  nonprofitId: string,
  userId: string,
) => Promise<PhilWriteMembership>;

export interface AuthorizePhilWriteInput {
  action: string;
  nonprofitId: string;
  userId: string;
  actor: PhilWriteActor;
  /** Consulted for a model actor only. Defaults to the most restrictive level. */
  autonomy?: PhilAutonomyLevel;
  /** Service-role client for the default loader. Required unless loadMembership given. */
  client?: GateClient;
  /** Test / caller seam; defaults to `loadWriteMembership` over `client`. */
  loadMembership?: PhilWriteMembershipLoader;
  /** The pack chain's answer for this action, from `evaluateActionPolicy`. */
  policy?: PolicyDecision | null;
  policyOverride?: PolicyOverride | null;
  /** Optional org jurisdiction override; otherwise loaded from `nonprofits` when a verb maps. */
  policyOrg?: PolicyOrg | null;
  /** Action payload evaluated against the org's jurisdiction pack chain (`US` / `US-CA`). */
  policyPayload?: PolicyPayload;
  policyAsOf?: IsoDate;
  policyToday?: IsoDate;
  policyRegistry?: ReadonlyMap<PackCode, JurisdictionPack>;
}

const textOrNull = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

async function loadWritePolicyOrg(
  client: GateClient | undefined,
  nonprofitId: string,
): Promise<PolicyOrg> {
  if (!client) return { jurisdictionCode: 'US', state: null };
  try {
    const res = await client
      .from('nonprofits')
      .select('jurisdiction_code, country, state')
      .eq('id', nonprofitId)
      .maybeSingle();
    if (!res.error && res.data) {
      return {
        jurisdictionCode:
          textOrNull(res.data.jurisdiction_code) ?? textOrNull(res.data.country) ?? 'US',
        state: textOrNull(res.data.state),
      };
    }
  } catch {
    // Narrow fake clients in unit tests may only stub owner_id; fall back to federal baseline.
  }
  return { jurisdictionCode: 'US', state: null };
}

/**
 * Evaluate the org's jurisdiction pack chain (`US` / `US-CA`) by default whenever
 * `action` maps to a governed verb in `VERB_FOR_ACTION` and the caller did not
 * pass an explicit `policy` decision.
 */
async function resolveWritePolicy(input: AuthorizePhilWriteInput): Promise<PolicyDecision | null> {
  if (input.policy !== undefined) return input.policy;
  const verb = verbForAction(input.action);
  if (!verb) return null;
  const org = input.policyOrg ?? (await loadWritePolicyOrg(input.client, input.nonprofitId));
  const payload = input.policyPayload ?? {};
  const asOf = resolveVerbEffectiveDate(verb, payload, input.policyAsOf, input.policyToday);
  return evaluateActionPolicy({
    org,
    verb,
    payload,
    asOf,
    today: input.policyToday,
    registry: input.policyRegistry,
  });
}

/** Load the membership, evaluate jurisdiction policy if governed, then decide. */
export async function authorizePhilWrite(
  input: AuthorizePhilWriteInput,
): Promise<PhilWriteDecision> {
  const load: PhilWriteMembershipLoader =
    input.loadMembership ??
    ((nonprofitId, userId) => {
      if (!input.client) {
        throw new Error('philWriteGate: a client or loadMembership seam is required');
      }
      return loadWriteMembership(input.client, nonprofitId, userId);
    });
  const [membership, policy] = await Promise.all([
    load(input.nonprofitId, input.userId),
    resolveWritePolicy(input),
  ]);
  return decidePhilWrite({
    action: input.action,
    actor: input.actor,
    membership,
    autonomy: input.autonomy,
    policy,
    policyOverride: input.policyOverride,
  });
}

/**
 * The one line every write action calls. Throws the client-safe message on a
 * denial (the domain router maps it to 403), returns the decision when allowed
 * so a caller may audit the level and role it ran under.
 */
export async function assertPhilWriteAllowed(
  input: AuthorizePhilWriteInput,
): Promise<PhilWriteDecision> {
  const decision = await authorizePhilWrite(input);
  if (!decision.allowed) {
    console.warn(
      `[phil-write-gate] DENIED action=${decision.action} actor=${decision.actor} ` +
        `level=${decision.level} required=${decision.requiredRole} ` +
        `effective=${decision.effectiveRole} reason=${decision.reason}`,
    );
    throw new Error(decision.message);
  }
  return decision;
}
