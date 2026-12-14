import { describe, expect, it } from 'vitest';
import {
  checkedPolicyAccess,
  formatPolicyThreshold,
  parsePolicyThreshold,
  policyFailure,
} from './financePolicyModel';

const scope = { nonprofitId: 'org-a', entityType: 'invoice' as const };
const policy = {
  nonprofit_id: 'org-a',
  entity_type: 'invoice',
  policy_revision: 7,
  policy_hash: 'a'.repeat(64),
  currency: 'JPY',
  threshold_minor_units: 10000,
  required_approvals: 2,
  distinct_approvers: true,
  can_manage_policy: true,
};

describe('finance policy threshold contract', () => {
  it.each([
    ['0', 0],
    ['0.01', 1],
    ['100.00', 10000],
    ['001.2', 120],
    ['90071992547409.91', Number.MAX_SAFE_INTEGER],
  ] as const)('parses exact fixed hundredths from %s', (input, expected) => {
    expect(parsePolicyThreshold(input)).toBe(expected);
  });

  it.each([
    '',
    ' ',
    '-1',
    '+1',
    '1e2',
    '1,000',
    '.50',
    '0.001',
    'NaN',
    'Infinity',
    '90071992547409.92',
    '9007199254740991',
  ])('refuses unsafe or ambiguous input %s', (input) => {
    expect(() => parsePolicyThreshold(input)).toThrow();
  });

  it('formats exactly without using currency-specific rounding', () => {
    expect(formatPolicyThreshold(9001)).toBe('90.01');
    expect(formatPolicyThreshold(Number.MAX_SAFE_INTEGER)).toBe('90071992547409.91');
  });
});

describe('canonical policy and actual management capability', () => {
  it('accepts only an explicit server boolean as authority', () => {
    expect(checkedPolicyAccess(policy, scope).canManage).toBe(true);
    expect(checkedPolicyAccess({ ...policy, can_manage_policy: false }, scope).canManage).toBe(
      false,
    );
    for (const value of [undefined, null, 'true', 1, {}, []]) {
      expect(
        checkedPolicyAccess({ ...policy, can_manage_policy: value }, scope).canManage,
      ).toBeNull();
    }
  });

  it('preserves the server no-policy state without guessing currency', () => {
    const result = checkedPolicyAccess(
      {
        ...policy,
        policy_revision: 0,
        currency: null,
        threshold_minor_units: 0,
        required_approvals: 1,
      },
      scope,
    );
    expect(result.policy.currency).toBeNull();
    expect(result.policy.required_approvals).toBe(1);
  });

  it.each([
    null,
    { ...policy, nonprofit_id: 'org-b' },
    { ...policy, entity_type: 'expense_request' },
    { ...policy, policy_revision: -1 },
    { ...policy, policy_hash: 'unbound' },
    { ...policy, threshold_minor_units: Number.MAX_SAFE_INTEGER + 1 },
    { ...policy, threshold_minor_units: -1 },
    { ...policy, threshold_minor_units: '10000' },
    { ...policy, required_approvals: 0 },
    { ...policy, required_approvals: 11 },
    { ...policy, distinct_approvers: false },
    { ...policy, currency: null },
    { ...policy, currency: 'jpy' },
    { ...policy, policy_revision: 0 },
  ])('refuses malformed or differently scoped canonical policy', (value) => {
    expect(() => checkedPolicyAccess(value, scope)).toThrow();
  });

  it('distinguishes stale, denied and unavailable failures', () => {
    expect(policyFailure({ code: '40001' }, 'save')).toMatch(/changed|newer/i);
    expect(policyFailure({ code: '42501' }, 'save')).toMatch(/access|permission/i);
    expect(policyFailure({ status: 403 }, 'load')).toMatch(/access|permission/i);
    expect(policyFailure({ code: 'PGRST202' }, 'load')).toMatch(/unavailable/i);
    expect(policyFailure(new Error('private SQL details'), 'load')).not.toContain('private SQL');
  });
});
