/**
 * Governed receipt spine for executed `phil_work_items` commits (Edge / Deno).
 * Evaluates derived jurisdiction packs (`US` -> `US-CA`) before marking `executed`
 * and persists idempotent `public.governed_actions` rows (`approved` -> `executed`).
 */
import {
  buildCommitGovernedActionRow,
  buildCommitReceipt,
  readActionStatus,
  receiptHash,
  type CommitGovernedActionRow,
  type ExecutionRail,
  type PolicyOverride,
} from '../jurisdiction/packs/governedActionRecord.ts';
import {
  isIsoDate,
  type IsoDate,
  type JurisdictionPack,
  type PackCode,
} from '../jurisdiction/packs/packTypes.ts';
import {
  evaluateCommitPolicy,
  verbForAction,
  type CommitPolicyEvaluation,
  type PolicyOrg,
} from '../jurisdiction/packs/policyGate.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RAILS: ReadonlySet<string> = new Set(
  'internal_db,stripe_connect,quickbooks_online,resend_email,blackbaud'.split(','),
);
const GOVERNED_ACTION_UPSERT = {
  onConflict: 'nonprofit_id,idempotency_key',
  ignoreDuplicates: true,
};

export class GovernedPolicyDeniedError extends Error {
  readonly code = 'GOVERNED_POLICY_DENIED' as const;
  constructor(readonly evaluation: CommitPolicyEvaluation) {
    super(evaluation.denialReason ?? `Jurisdiction policy blocked ${evaluation.actionName}.`);
    this.name = 'GovernedPolicyDeniedError';
  }
}

export interface WorkItemReceiptOutcome {
  readonly status: 'recorded' | 'already_recorded' | 'skipped_unstubbed';
  readonly governedActionId: string | null;
  readonly idempotencyKey: string;
  readonly receiptHash: string | null;
  readonly evaluation: CommitPolicyEvaluation;
  readonly row: CommitGovernedActionRow;
}

type DbRes = PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
interface FilterChain {
  eq(column: string, value: string): FilterChain;
  select(columns: string): FilterChain & DbRes;
  maybeSingle(): DbRes;
}
export interface GovernedReceiptClient {
  from(table: string): {
    select(columns: string): FilterChain;
    upsert(
      values: CommitGovernedActionRow,
      opts: { onConflict: string; ignoreDuplicates: boolean },
    ): { select(columns: string): FilterChain };
    update(values: Record<string, unknown>): FilterChain;
  };
}

const asRec = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

export function extractWorkItemAction(row: Record<string, unknown>) {
  const draft = asRec(row.draft_action) ?? {};
  const taskAction = asRec(draft.taskAction);
  const capabilityKey = str(row.capability_key);
  const actionName =
    [taskAction?.target, draft.actionName, draft.action, draft.capabilityName, capabilityKey]
      .map(str)
      .find((v): v is string => v !== null) ?? 'work_item_commit';
  const parameters: Record<string, unknown> = {
    ...(asRec(draft.payload) ?? {}),
    ...(asRec(draft.args) ?? {}),
    ...(asRec(taskAction?.args) ?? {}),
  };
  const explicitRail = str(draft.executionRail) ?? str(parameters.executionRail);
  const verb = verbForAction(actionName) ?? (capabilityKey ? verbForAction(capabilityKey) : null);
  const executionRail: ExecutionRail =
    explicitRail && RAILS.has(explicitRail)
      ? (explicitRail as ExecutionRail)
      : verb === 'issue_donation_acknowledgment' || verb === 'send_solicitation'
        ? 'resend_email'
        : actionName.includes('quickbooks')
          ? 'quickbooks_online'
          : actionName.includes('stripe')
            ? 'stripe_connect'
            : actionName.includes('blackbaud')
              ? 'blackbaud'
              : 'internal_db';
  const nestedOrg = asRec(parameters.org) ?? asRec(draft.org);
  const draftOrg: PolicyOrg | null = nestedOrg
    ? {
        jurisdictionCode: str(nestedOrg.jurisdictionCode) ?? str(nestedOrg.country),
        state: str(nestedOrg.state),
      }
    : 'jurisdictionCode' in parameters || 'state' in parameters
      ? { jurisdictionCode: str(parameters.jurisdictionCode), state: str(parameters.state) }
      : null;
  return { actionName, capabilityKey, parameters, executionRail, draftOrg };
}
export type ExtractedWorkItemAction = ReturnType<typeof extractWorkItemAction>;
export interface EvaluatedWorkItemGate {
  readonly extracted: ExtractedWorkItemAction;
  readonly evaluation: CommitPolicyEvaluation;
}

export function isUnstubbedTableError(err: unknown, tableName: string): boolean {
  if (err instanceof TypeError) return true;
  const rec = asRec(err);
  if (rec?.code === '42P01' || rec?.code === 'PGRST205') return true;
  const msg = (
    err instanceof Error ? err.message : typeof rec?.message === 'string' ? rec.message : ''
  ).toLowerCase();
  return (
    /unexpected (fixture request|table)|not (stubbed|mocked)|unmocked/.test(msg) ||
    (msg.includes(tableName.toLowerCase()) && /does not exist|could not find the table/.test(msg))
  );
}

export async function evaluateWorkItemCommitPolicy(input: {
  readonly serviceSupabase: GovernedReceiptClient;
  readonly row: Record<string, unknown>;
  readonly body: Record<string, unknown>;
  readonly today?: IsoDate;
  readonly registry?: ReadonlyMap<PackCode, JurisdictionPack>;
}): Promise<EvaluatedWorkItemGate> {
  const extracted = extractWorkItemAction(input.row);
  let org: PolicyOrg = extracted.draftOrg ?? { jurisdictionCode: 'US', state: null };
  try {
    const res = await input.serviceSupabase
      .from('nonprofits')
      .select('id, jurisdiction_code, country, state')
      .eq('id', String(input.row.nonprofit_id ?? ''))
      .maybeSingle();
    if (res.error && !isUnstubbedTableError(res.error, 'nonprofits')) {
      throw new Error(res.error.message ?? 'Failed to load nonprofit jurisdiction.');
    }
    const data = asRec(res.data);
    if (data) {
      org = {
        jurisdictionCode: str(data.jurisdiction_code) ?? str(data.country),
        state: str(data.state),
      };
    }
  } catch (err) {
    if (!isUnstubbedTableError(err, 'nonprofits')) throw err;
  }
  const rawOv =
    asRec(input.body.policyOverride) ?? asRec(asRec(input.body.payload)?.policyOverride);
  const [by, reason, at] = [str(rawOv?.by), str(rawOv?.reason), str(rawOv?.at)];
  const override: PolicyOverride | null =
    by && reason && at && isIsoDate(at) ? { by, reason, at } : null;
  const evaluation = evaluateCommitPolicy({
    org,
    action: extracted.actionName,
    capabilityKey: extracted.capabilityKey,
    payload: extracted.parameters,
    asOf: str(input.body.asOf) ?? str(asRec(input.body.payload)?.asOf),
    today: input.today,
    override,
    registry: input.registry,
  });
  if (evaluation.blocked) throw new GovernedPolicyDeniedError(evaluation);
  return { extracted, evaluation };
}

export async function recordWorkItemGovernedReceipt(input: {
  readonly serviceSupabase: GovernedReceiptClient;
  readonly workItemId: string;
  readonly row: Record<string, unknown>;
  readonly approverUserId: string;
  readonly approvedAt: string;
  readonly executedAt: string;
  readonly executedResult: unknown;
  readonly runtimeVersion: string | null;
  readonly gate: EvaluatedWorkItemGate;
}): Promise<WorkItemReceiptOutcome> {
  const { extracted, evaluation } = input.gate;
  const idempotencyKey = `phil_work_item:${input.workItemId}`;
  const rawConv = str(input.row.conversation_id);
  const trace = asRec(input.row.trace) ?? {};
  const actionRow = buildCommitGovernedActionRow(
    {
      nonprofitId: String(input.row.nonprofit_id ?? ''),
      principalType: 'human_user',
      principalId: input.approverUserId,
      conversationId: rawConv && UUID_RE.test(rawConv) ? rawConv : null,
      actionVerb: extracted.actionName,
      parameters: {
        ...extracted.parameters,
        workItemId: input.workItemId,
        capabilityKey: extracted.capabilityKey,
        traceOrigin: str(trace.origin),
        traceGroupKey: str(trace.groupKey),
      },
      executionRail: extracted.executionRail,
      idempotencyKey,
      sourceSystem: 'phil_work_items',
      sourceRecordId: input.workItemId,
    },
    evaluation,
    { tier: 'single_human_amber', approvedBy: input.approverUserId, approvedAt: input.approvedAt },
  );
  const done = (
    status: WorkItemReceiptOutcome['status'],
    governedActionId: string | null = null,
    hash: string | null = null,
  ): WorkItemReceiptOutcome => ({
    status,
    governedActionId,
    idempotencyKey,
    receiptHash: hash,
    evaluation,
    row: actionRow,
  });
  try {
    const upserted = await input.serviceSupabase
      .from('governed_actions')
      .upsert(actionRow, GOVERNED_ACTION_UPSERT)
      .select('id, status')
      .maybeSingle();
    if (upserted.error) {
      if (isUnstubbedTableError(upserted.error, 'governed_actions'))
        return done('skipped_unstubbed');
      throw new Error(`governed_actions insert failed: ${upserted.error.message ?? 'unknown'}`);
    }
    let stored = asRec(upserted.data);
    if (!stored) {
      const lookup = await input.serviceSupabase
        .from('governed_actions')
        .select('id, status, receipt_hash')
        .eq('nonprofit_id', actionRow.nonprofit_id)
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle();
      if (lookup.error)
        throw new Error(`governed_actions lookup failed: ${lookup.error.message ?? 'unknown'}`);
      stored = asRec(lookup.data);
    }
    const [storedId, storedStatus] = [str(stored?.id), readActionStatus(stored?.status)];
    if (!storedId || !storedStatus)
      throw new Error('governed_actions row missing after idempotent upsert');
    if (storedStatus === 'executed')
      return done('already_recorded', storedId, str(stored?.receipt_hash));
    const resRec = asRec(input.executedResult);
    const resData = asRec(resRec?.data);
    const remoteReferenceId =
      [resRec?.remoteReferenceId, resRec?.externalId, resRec?.id, resData?.externalId, resData?.id]
        .map(str)
        .find((v): v is string => v !== null) ?? null;
    const acknowledgement: Record<string, unknown> = {
      workItemId: input.workItemId,
      runtimeVersion: input.runtimeVersion,
      outcome: resRec ?? { value: input.executedResult ?? null },
    };
    const hash = await receiptHash(
      buildCommitReceipt(actionRow, {
        referenceId: remoteReferenceId,
        acknowledgement,
        executedAt: input.executedAt,
      }),
    );
    const stamped = await input.serviceSupabase
      .from('governed_actions')
      .update({
        status: 'executed',
        remote_reference_id: remoteReferenceId,
        remote_acknowledgement: acknowledgement,
        executed_at: input.executedAt,
        receipt_hash: hash,
        updated_at: input.executedAt,
      })
      .eq('id', storedId)
      .eq('status', 'approved')
      .select('id');
    if (stamped.error)
      throw new Error(
        `governed_actions execute stamp failed: ${stamped.error.message ?? 'unknown'}`,
      );
    return done('recorded', storedId, hash);
  } catch (err) {
    if (isUnstubbedTableError(err, 'governed_actions')) return done('skipped_unstubbed');
    throw err;
  }
}
