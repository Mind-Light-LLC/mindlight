import type {
  FinanceApprovalEntityType,
  FinanceApprovalPolicy,
  SetFinanceApprovalPolicyParams,
} from '@api/domains/approvals';

export interface PolicyScope {
  nonprofitId: string;
  entityType: FinanceApprovalEntityType;
}
export interface PolicyFields {
  currency: string;
  threshold: string;
  approvers: string;
}
export interface PolicyAccess {
  policy: FinanceApprovalPolicy;
  canManage: boolean | null;
}
class PolicyValueError extends Error {}
const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

export function parsePolicyThreshold(value: string): number {
  const text = value.trim();
  const match = text.length <= 128 ? /^(\d+)(?:\.(\d{1,2}))?$/.exec(text) : null;
  if (!match)
    throw new PolicyValueError('Enter a nonnegative amount with at most two decimal places.');
  const units = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  if (units > BigInt(Number.MAX_SAFE_INTEGER))
    throw new PolicyValueError('The threshold exceeds the supported range.');
  return Number(units);
}

export function formatPolicyThreshold(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new PolicyValueError('The saved threshold is invalid. Reload the rule.');
  const units = BigInt(value);
  return `${units / 100n}.${String(units % 100n).padStart(2, '0')}`;
}

export function checkedPolicy(value: unknown, scope: PolicyScope): FinanceApprovalPolicy {
  const p = record(value);
  if (
    !p ||
    p.nonprofit_id !== scope.nonprofitId ||
    p.entity_type !== scope.entityType ||
    typeof p.policy_revision !== 'number' ||
    !Number.isSafeInteger(p.policy_revision) ||
    p.policy_revision < 0 ||
    typeof p.policy_hash !== 'string' ||
    !/^[a-f0-9]{64}$/.test(p.policy_hash) ||
    typeof p.threshold_minor_units !== 'number' ||
    !Number.isSafeInteger(p.threshold_minor_units) ||
    p.threshold_minor_units < 0 ||
    typeof p.required_approvals !== 'number' ||
    !Number.isInteger(p.required_approvals) ||
    p.required_approvals < 1 ||
    p.required_approvals > 10 ||
    p.distinct_approvers !== true ||
    !(p.currency === null || (typeof p.currency === 'string' && /^[A-Z]{3}$/.test(p.currency))) ||
    (p.policy_revision === 0
      ? p.currency !== null || p.threshold_minor_units !== 0 || p.required_approvals !== 1
      : p.currency === null)
  ) {
    throw new PolicyValueError(
      'The returned rule is incomplete or belongs to a different scope. Reload the rule.',
    );
  }
  return {
    nonprofit_id: scope.nonprofitId,
    entity_type: scope.entityType,
    policy_revision: p.policy_revision,
    policy_hash: p.policy_hash,
    currency: typeof p.currency === 'string' ? p.currency : null,
    threshold_minor_units: p.threshold_minor_units,
    required_approvals: p.required_approvals,
    distinct_approvers: true,
  };
}

export function checkedPolicyAccess(value: unknown, scope: PolicyScope): PolicyAccess {
  const policy = checkedPolicy(value, scope);
  const capability = record(value)?.can_manage_policy;
  return { policy, canManage: typeof capability === 'boolean' ? capability : null };
}

export function policySaveParams(
  scope: PolicyScope,
  policy: FinanceApprovalPolicy,
  fields: PolicyFields,
): SetFinanceApprovalPolicyParams {
  const currency = fields.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency))
    throw new PolicyValueError('Enter an explicit three-letter currency code.');
  if (!/^(?:[1-9]|10)$/.test(fields.approvers))
    throw new PolicyValueError('Choose one to ten distinct approvers.');
  return {
    ...scope,
    currency,
    thresholdMinorUnits: parsePolicyThreshold(fields.threshold),
    requiredApprovals: Number(fields.approvers),
    expectedPolicyRevision: policy.policy_revision,
  };
}

export function policyFailure(failure: unknown, phase: 'load' | 'save'): string {
  if (failure instanceof PolicyValueError) return failure.message;
  const error = record(failure);
  if (error?.code === '40001')
    return 'This approval rule changed. Reload the newer rule before saving.';
  if (error?.code === '42501' || error?.status === 403)
    return 'Finance policy access was denied. Reload after your access is restored.';
  if (error?.code === 'PGRST202' || error?.code === '42883')
    return 'Approval rule settings are unavailable in this workspace. Reload when available.';
  return phase === 'save'
    ? 'The save could not be confirmed. Reload before another save.'
    : 'Could not load the approval rule. Reload to try again.';
}
