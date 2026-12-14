import { describe, it, expect } from 'vitest';
import type { ApprovalEvent, ReviewerRole, ApprovalDecision } from '@api';
import { reduceApprovalEvents } from './approvalReducer';

function event(
  role: ReviewerRole,
  decision: ApprovalDecision,
  createdAt: string,
  note = '',
  orderIndex = 0,
): ApprovalEvent {
  return {
    id: `${role}-${createdAt}`,
    applicationId: 'app1',
    reviewerRole: role,
    decision,
    note,
    actorId: 'user-1',
    orderIndex,
    createdAt,
  };
}

const T0 = '2026-07-04T00:00:00.000Z';
const T1 = '2026-07-04T01:00:00.000Z';

describe('reduceApprovalEvents', () => {
  it('returns pending with every role null when there are no events', () => {
    const state = reduceApprovalEvents([]);
    expect(state.readiness).toBe('pending');
    expect(state.perRole.grants_lead.decision).toBeNull();
    expect(state.perRole.executive.decision).toBeNull();
  });

  it('keeps the latest decision per role by created order', () => {
    const state = reduceApprovalEvents([
      event('finance', 'approved', T0, 'first'),
      event('finance', 'changes_requested', T1, 'second'),
    ]);
    expect(state.perRole.finance.decision).toBe('changes_requested');
    expect(state.perRole.finance.lastNote).toBe('second');
    expect(state.perRole.finance.lastEventAt).toBe(T1);
  });

  it('breaks a created_at tie by order_index', () => {
    const state = reduceApprovalEvents([
      event('finance', 'approved', T0, 'a', 1),
      event('finance', 'rejected', T0, 'b', 2),
    ]);
    expect(state.perRole.finance.decision).toBe('rejected');
  });

  it('reports approved only when all required roles approved', () => {
    const state = reduceApprovalEvents([
      event('grants_lead', 'approved', T0),
      event('program', 'approved', T0),
      event('finance', 'approved', T0),
      event('executive', 'approved', T0),
    ]);
    expect(state.readiness).toBe('approved');
  });

  it('blocks readiness when a required role requests changes', () => {
    const state = reduceApprovalEvents([
      event('grants_lead', 'approved', T0),
      event('finance', 'changes_requested', T0),
    ]);
    expect(state.readiness).toBe('changes_requested');
  });

  it('blocks readiness when a required role is rejected', () => {
    const state = reduceApprovalEvents([
      event('grants_lead', 'approved', T0),
      event('finance', 'rejected', T0),
    ]);
    expect(state.readiness).toBe('changes_requested');
  });

  it('stays pending on a partial chain', () => {
    const state = reduceApprovalEvents([event('grants_lead', 'approved', T0)]);
    expect(state.readiness).toBe('pending');
  });
});
