/**
 * Governed action record (Edge / Deno): row builder, stored-policy reader, and
 * portable receipt builder for `public.governed_actions`.
 */
import { stableHashJson } from '../../auditLogWrite.ts';
import type { GovernedVerb, IsoDate, PolicyDecision } from './packTypes.ts';
import type { CommitPolicyEvaluation } from './policyGate.ts';

export type PrincipalType = 'human_user' | 'internal_agent' | 'independent_agent';
export type ExecutionRail =
  'internal_db' | 'stripe_connect' | 'quickbooks_online' | 'resend_email' | 'blackbaud';
export type ApprovalTier = 'autonomous_green' | 'single_human_amber' | 'dual_control_red';
export type GovernedActionStatus = 'policy_blocked' | 'approved' | 'pending_approval';
export type GovernedActionName = GovernedVerb | (string & {});
export type ActionStatus =
  | 'proposed'
  | 'simulated'
  | 'policy_blocked'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'executing'
  | 'executed'
  | 'failed'
  | 'cancelled';

const ACTION_STATUSES: ReadonlySet<string> = new Set(
  'proposed,simulated,policy_blocked,pending_approval,approved,rejected,executing,executed,failed,cancelled'.split(
    ',',
  ),
);
export const readActionStatus = (v: unknown): ActionStatus | null =>
  typeof v === 'string' && ACTION_STATUSES.has(v) ? (v as ActionStatus) : null;

export interface PolicyOverride {
  readonly by: string;
  readonly reason: string;
  readonly at: IsoDate;
}
export interface GovernedActionDraft<TVerb extends string = GovernedVerb> {
  readonly nonprofitId: string;
  readonly principalType: PrincipalType;
  readonly principalId: string;
  readonly actionVerb: TVerb;
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly executionRail: ExecutionRail;
  readonly idempotencyKey: string;
  readonly conversationId?: string | null;
  readonly sourceSystem?: string;
  readonly sourceRecordId?: string | null;
}
export type CommitGovernedActionDraft = GovernedActionDraft<GovernedActionName>;

export type Approval =
  | { readonly tier: 'autonomous_green' }
  | {
      readonly tier: 'single_human_amber' | 'dual_control_red';
      readonly approvedBy: string | null;
      readonly approvedAt: string | null;
    };

export interface PolicyEvaluationBlock {
  readonly decision: PolicyDecision;
  readonly override: PolicyOverride | null;
  readonly blocked: boolean;
}
export interface GovernedActionRow<
  TEval = PolicyEvaluationBlock,
  TVerb extends string = GovernedVerb,
> {
  readonly nonprofit_id: string;
  readonly principal_type: PrincipalType;
  readonly principal_id: string;
  readonly conversation_id: string | null;
  readonly action_verb: TVerb;
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly policy_jurisdiction: string;
  readonly policy_evaluation: TEval;
  readonly status: GovernedActionStatus;
  readonly approval_tier: ApprovalTier;
  readonly approved_by: string | null;
  readonly approved_at: string | null;
  readonly rejection_reason: string | null;
  readonly execution_rail: ExecutionRail;
  readonly idempotency_key: string;
  readonly source_system: string;
  readonly source_record_id: string | null;
}
export type CommitGovernedActionRow = GovernedActionRow<CommitPolicyEvaluation, string>;

type Json = Record<string, unknown>;
const isJson = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string';
const isTextOrNull = (v: unknown): boolean => v === null || isText(v);
const everyJson = (v: unknown, check: (item: Json) => boolean): boolean =>
  Array.isArray(v) && v.every((item) => isJson(item) && check(item));
const EFFECTS: ReadonlySet<unknown> = new Set('permit,require,refuse,abstain'.split(','));
const GAP_REASONS: ReadonlySet<unknown> = new Set(
  'unresearched,no_version_effective_at,no_clause,missing_input'.split(','),
);
const REQ_FIELD: ReadonlyMap<unknown, string> = new Map([
  ['disclosure_text', 'text'],
  ['registration_on_file', 'authority'],
  ['content_field', 'field'],
]);
const isClause = (c: Json): boolean =>
  isText(c.pack) && isText(c.clauseId) && typeof c.version === 'number';
const isReq = (r: Json): boolean =>
  REQ_FIELD.has(r.kind) && isText(r[REQ_FIELD.get(r.kind) as string]);
const isGap = (g: Json): boolean =>
  GAP_REASONS.has(g.reason) &&
  isText(g.dimension) &&
  isTextOrNull(g.pack) &&
  (g.detail === undefined || isTextOrNull(g.detail));
const isOverride = (o: unknown): boolean =>
  o === null || (isJson(o) && isText(o.by) && isText(o.reason) && isText(o.at));

export function readPolicyEvaluation(value: unknown): PolicyEvaluationBlock | null {
  if (!isJson(value) || !isJson(value.decision)) return null;
  const d = value.decision;
  const ok =
    EFFECTS.has(d.decision) &&
    isText(d.verb) &&
    isText(d.asOf) &&
    isTextOrNull(d.jurisdiction) &&
    everyJson(d.chain, (link) => isText(link.code)) &&
    everyJson(d.clauses, isClause) &&
    everyJson(d.requirementsUnmet, isReq) &&
    everyJson(d.gaps, isGap) &&
    (d.oldestVerifiedAt === undefined || isTextOrNull(d.oldestVerifiedAt)) &&
    typeof d.stale === 'boolean' &&
    isOverride(value.override) &&
    typeof value.blocked === 'boolean';
  return ok ? (value as unknown as PolicyEvaluationBlock) : null;
}

export const isBlocked = (d: PolicyDecision, override: PolicyOverride | null): boolean =>
  d.decision === 'refuse'
    ? true
    : d.decision === 'abstain'
      ? override === null
      : d.requirementsUnmet.length > 0;

const statusFrom = (blocked: boolean, a: Approval): GovernedActionStatus =>
  blocked
    ? 'policy_blocked'
    : a.tier === 'autonomous_green' || (a.approvedBy && a.approvedAt)
      ? 'approved'
      : 'pending_approval';

export const statusForDecision = (
  decision: PolicyDecision,
  approval: Approval,
  override: PolicyOverride | null,
): GovernedActionStatus => statusFrom(isBlocked(decision, override), approval);

function rejectionReason(d: PolicyDecision, override: PolicyOverride | null): string | null {
  if (!isBlocked(d, override)) return null;
  if (d.decision === 'refuse') return `${d.jurisdiction ?? 'the packs'} refuse ${d.verb}`;
  if (d.decision === 'abstain') return 'the packs abstain and no named person overrode';
  return `${d.requirementsUnmet.length} requirement(s) unmet`;
}

function draftFields<TVerb extends string>(d: GovernedActionDraft<TVerb>, approval: Approval) {
  const auto = approval.tier === 'autonomous_green';
  return {
    nonprofit_id: d.nonprofitId,
    principal_type: d.principalType,
    principal_id: d.principalId,
    conversation_id: d.conversationId ?? null,
    action_verb: d.actionVerb,
    parameters: d.parameters,
    approval_tier: approval.tier,
    approved_by: auto ? null : approval.approvedBy,
    approved_at: auto ? null : approval.approvedAt,
    execution_rail: d.executionRail,
    idempotency_key: d.idempotencyKey,
    source_record_id: d.sourceRecordId ?? null,
  };
}

export function buildGovernedActionRow(
  d: GovernedActionDraft,
  decision: PolicyDecision,
  approval: Approval,
  override: PolicyOverride | null = null,
): GovernedActionRow {
  const blocked = isBlocked(decision, override);
  return {
    ...draftFields(d, approval),
    policy_jurisdiction: decision.jurisdiction ?? 'ZZ',
    policy_evaluation: { decision, override, blocked },
    status: statusFrom(blocked, approval),
    rejection_reason: rejectionReason(decision, override),
    source_system: d.sourceSystem ?? 'mindlight',
  };
}

export function buildCommitGovernedActionRow(
  d: CommitGovernedActionDraft,
  ev: CommitPolicyEvaluation,
  approval: Approval,
): CommitGovernedActionRow {
  return {
    ...draftFields(d, approval),
    policy_jurisdiction: ev.jurisdiction ?? 'ZZ',
    policy_evaluation: ev,
    status: statusFrom(ev.blocked, approval),
    rejection_reason: ev.denialReason,
    source_system: d.sourceSystem ?? 'phil_work_items',
  };
}

export interface RemoteAcknowledgement {
  readonly referenceId: string | null;
  readonly acknowledgement: Readonly<Record<string, unknown>>;
  readonly executedAt: string;
}
export interface Receipt {
  readonly action_verb: GovernedVerb;
  readonly nonprofit_id: string;
  readonly principal: { readonly type: PrincipalType; readonly id: string };
  readonly policy: {
    readonly jurisdiction: string;
    readonly decision: PolicyDecision['decision'];
    readonly as_of: IsoDate;
    readonly chain: PolicyDecision['chain'];
    readonly clauses: string[];
    readonly oldest_verified_at: IsoDate | null;
    readonly stale: boolean;
    readonly override: PolicyOverride | null;
  };
  readonly execution: {
    readonly rail: ExecutionRail;
    readonly remote_reference_id: string | null;
    readonly executed_at: string;
  };
  readonly idempotency_key: string;
}

function receiptCommon<TEval, TVerb extends string>(
  row: GovernedActionRow<TEval, TVerb>,
  remote: RemoteAcknowledgement,
) {
  return {
    action_verb: row.action_verb,
    nonprofit_id: row.nonprofit_id,
    principal: { type: row.principal_type, id: row.principal_id },
    execution: {
      rail: row.execution_rail,
      remote_reference_id: remote.referenceId,
      executed_at: remote.executedAt,
    },
    idempotency_key: row.idempotency_key,
  };
}

export function buildReceipt(row: GovernedActionRow, remote: RemoteAcknowledgement): Receipt {
  const { decision, override } = row.policy_evaluation;
  return {
    ...receiptCommon(row, remote),
    policy: {
      jurisdiction: row.policy_jurisdiction,
      decision: decision.decision,
      as_of: decision.asOf,
      chain: decision.chain,
      clauses: decision.clauses.map((c) => `${c.pack}:${c.clauseId}@${c.version}`),
      oldest_verified_at: decision.oldestVerifiedAt,
      stale: decision.stale,
      override,
    },
  };
}

export function buildCommitReceipt(row: CommitGovernedActionRow, remote: RemoteAcknowledgement) {
  const ev = row.policy_evaluation;
  return {
    ...receiptCommon(row, remote),
    approval: {
      tier: row.approval_tier,
      approved_by: row.approved_by,
      approved_at: row.approved_at,
    },
    policy: {
      jurisdiction: row.policy_jurisdiction,
      verdict: ev.verdict,
      effective_date: ev.effectiveDate,
      pack_codes: ev.packCodes,
      chain: ev.chain,
      clauses: ev.clauseRefs,
      override: ev.override,
    },
  };
}
export type CommitReceipt = ReturnType<typeof buildCommitReceipt>;

export const receiptHash = (receipt: Receipt | CommitReceipt): Promise<string> =>
  stableHashJson(receipt);
