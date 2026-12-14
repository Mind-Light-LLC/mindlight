import { describe, it, expect } from 'vitest';
import { readApprovalEvent, readApprovalEvents } from './grantApprovals.types';

/**
 * The normalizer never throws, drops malformed rows, coerces unknown enums to
 * their honest defaults (reviewer_role -> grants_lead, decision ->
 * changes_requested), coerces a null note to '', and tolerates snake_case and
 * camelCase keys.
 */

describe('readApprovalEvent', () => {
  it('normalizes a well-formed row', () => {
    const row = readApprovalEvent({
      id: 'e1',
      application_id: 'app1',
      reviewer_role: 'finance',
      decision: 'approved',
      note: 'Budget checks out.',
      actor_id: 'user-1',
      order_index: 2,
      created_at: '2026-07-04T00:00:00.000Z',
    });
    expect(row).not.toBeNull();
    expect(row?.reviewerRole).toBe('finance');
    expect(row?.decision).toBe('approved');
    expect(row?.note).toBe('Budget checks out.');
    expect(row?.actorId).toBe('user-1');
    expect(row?.orderIndex).toBe(2);
  });

  it('tolerates camelCase keys', () => {
    const row = readApprovalEvent({
      reviewerRole: 'program',
      decision: 'approved',
      actorId: 'user-2',
      orderIndex: 5,
      createdAt: '2026-07-04T00:00:00.000Z',
    });
    expect(row?.reviewerRole).toBe('program');
    expect(row?.actorId).toBe('user-2');
    expect(row?.orderIndex).toBe(5);
  });

  it('coerces an unknown reviewer_role to grants_lead', () => {
    const row = readApprovalEvent({
      reviewer_role: 'mystery',
      decision: 'approved',
      actor_id: 'u',
    });
    expect(row?.reviewerRole).toBe('grants_lead');
  });

  it('coerces an unknown decision to changes_requested', () => {
    const row = readApprovalEvent({ reviewer_role: 'finance', decision: 'wild', actor_id: 'u' });
    expect(row?.decision).toBe('changes_requested');
  });

  it('coerces a null note to an empty string', () => {
    const row = readApprovalEvent({
      reviewer_role: 'finance',
      decision: 'approved',
      note: null,
      actor_id: 'u',
    });
    expect(row?.note).toBe('');
  });

  it('drops a row missing reviewer_role', () => {
    expect(readApprovalEvent({ decision: 'approved', actor_id: 'u' })).toBeNull();
  });

  it('drops a row missing actor_id', () => {
    expect(readApprovalEvent({ reviewer_role: 'finance', decision: 'approved' })).toBeNull();
  });

  it('drops a non-object and an array', () => {
    expect(readApprovalEvent(null)).toBeNull();
    expect(readApprovalEvent('x')).toBeNull();
    expect(readApprovalEvent([{ reviewer_role: 'finance', actor_id: 'u' }])).toBeNull();
  });
});

describe('readApprovalEvents', () => {
  it('returns [] for non-array input and never throws', () => {
    expect(readApprovalEvents(null)).toEqual([]);
    expect(readApprovalEvents({})).toEqual([]);
  });

  it('drops bad entries and keeps good ones', () => {
    const rows = readApprovalEvents([
      { reviewer_role: 'finance', decision: 'approved', actor_id: 'u1' },
      { reviewer_role: 'finance' },
      42,
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].reviewerRole).toBe('finance');
  });
});
