import { describe, expect, it } from 'vitest';
import {
  APPROVER_FLOOR,
  OPERATOR_ROLES,
  OPERATOR_ROLE_COPY,
  OPERATOR_ROLE_RANK,
  canDecideRoutedWork,
  effectiveOperatorRole,
  hasExplicitOperatorRole,
  isOperatorRole,
} from './operatorRole';

/**
 * The mapping is pinned case by case against the Edge resolver
 * (`philApproverResolverShared.effectiveOperatorRole`), because the picker shows
 * what this file computes and the server enforces what that file computes. The
 * two drifting apart is a screen lying about authority.
 */
describe('effectiveOperatorRole', () => {
  it('derives from the legacy role when no override is set', () => {
    expect(effectiveOperatorRole({ role: 'owner', operator_role: null })).toBe('owner');
    expect(effectiveOperatorRole({ role: 'founder' })).toBe('owner');
    expect(effectiveOperatorRole({ role: 'admin', operator_role: null })).toBe('admin');
    expect(effectiveOperatorRole({ role: 'executive_director' })).toBe('admin');
    expect(effectiveOperatorRole({ role: 'board_chair' })).toBe('approver');
    expect(effectiveOperatorRole({ role: 'board_member' })).toBe('approver');
    expect(effectiveOperatorRole({ role: 'volunteer' })).toBe('viewer');
    expect(effectiveOperatorRole({ role: 'guest' })).toBe('viewer');
    expect(effectiveOperatorRole({ role: 'staff' })).toBe('operator');
    expect(effectiveOperatorRole({ role: 'manager' })).toBe('operator');
    expect(effectiveOperatorRole({})).toBe('operator');
  });

  it('lets an explicit override win in both directions', () => {
    // Promotion: a staff member deliberately made an approver.
    expect(effectiveOperatorRole({ role: 'staff', operator_role: 'approver' })).toBe('approver');
    // Demotion: an admin deliberately made a viewer.
    expect(effectiveOperatorRole({ role: 'admin', operator_role: 'viewer' })).toBe('viewer');
    // The stale prod default: role=admin with the literal 'operator' reads as operator,
    // exactly as the server reads it. This is the row the flag flip exposes.
    expect(effectiveOperatorRole({ role: 'admin', operator_role: 'operator' })).toBe('operator');
  });

  it('ignores whitespace, case, and values outside the constraint', () => {
    expect(effectiveOperatorRole({ role: 'Admin', operator_role: '  Approver ' })).toBe('approver');
    expect(effectiveOperatorRole({ role: 'admin', operator_role: 'superuser' })).toBe('admin');
    expect(effectiveOperatorRole({ role: 'admin', operator_role: '' })).toBe('admin');
  });
});

describe('the ladder', () => {
  it('ranks the five roles in the constraint order', () => {
    expect([...OPERATOR_ROLES]).toEqual(['viewer', 'operator', 'approver', 'admin', 'owner']);
    expect(OPERATOR_ROLES.map((r) => OPERATOR_ROLE_RANK[r])).toEqual([0, 1, 2, 3, 4]);
    expect(APPROVER_FLOOR).toBe('approver');
  });

  it('only approver and above may decide routed work', () => {
    expect(canDecideRoutedWork('viewer')).toBe(false);
    expect(canDecideRoutedWork('operator')).toBe(false);
    expect(canDecideRoutedWork('approver')).toBe(true);
    expect(canDecideRoutedWork('admin')).toBe(true);
    expect(canDecideRoutedWork('owner')).toBe(true);
  });

  it('has a label and a description for every role the picker offers', () => {
    for (const role of OPERATOR_ROLES) {
      expect(OPERATOR_ROLE_COPY[role].label.length).toBeGreaterThan(0);
      expect(OPERATOR_ROLE_COPY[role].description.length).toBeGreaterThan(0);
    }
  });

  it('tells a set role from a derived one', () => {
    expect(hasExplicitOperatorRole({ operator_role: 'approver' })).toBe(true);
    expect(hasExplicitOperatorRole({ operator_role: null })).toBe(false);
    expect(hasExplicitOperatorRole({ operator_role: 'not-a-role' })).toBe(false);
    expect(isOperatorRole('owner')).toBe(true);
    expect(isOperatorRole('member')).toBe(false);
  });
});
