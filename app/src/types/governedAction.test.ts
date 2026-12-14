import { describe, expect, it } from 'vitest';
import { isTerminalAction, requiresHumanApproval, type GovernedAction } from './governedAction';

describe('governedAction', () => {
  const baseAction: GovernedAction = {
    id: '22222222-2222-2222-2222-222222222222',
    nonprofit_id: 'test-org',
    tenant_id: 'test-org',
    principal_type: 'human_user',
    principal_id: '33333333-3333-3333-3333-333333333333',
    action_verb: 'finance.qbo.create_bill',
    parameters: { amount: 500 },
    policy_jurisdiction: 'US',
    policy_evaluation: { passed: true },
    simulated_effect: {},
    status: 'proposed',
    approval_tier: 'single_human_amber',
    execution_rail: 'quickbooks_online',
    idempotency_key: 'idem-12345',
    remote_acknowledgement: {},
    source_system: 'mindlight',
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
  };

  it('identifies terminal action statuses', () => {
    expect(isTerminalAction(baseAction)).toBe(false);

    expect(isTerminalAction({ ...baseAction, status: 'approved' })).toBe(false);
    expect(isTerminalAction({ ...baseAction, status: 'executing' })).toBe(false);

    expect(isTerminalAction({ ...baseAction, status: 'executed' })).toBe(true);
    expect(isTerminalAction({ ...baseAction, status: 'failed' })).toBe(true);
    expect(isTerminalAction({ ...baseAction, status: 'rejected' })).toBe(true);
    expect(isTerminalAction({ ...baseAction, status: 'cancelled' })).toBe(true);
  });

  it('identifies whether an action requires human approval', () => {
    expect(requiresHumanApproval(baseAction)).toBe(true);
    expect(requiresHumanApproval({ ...baseAction, approval_tier: 'dual_control_red' })).toBe(true);
    expect(requiresHumanApproval({ ...baseAction, approval_tier: 'autonomous_green' })).toBe(false);
  });
});
