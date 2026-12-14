import { describe, expect, it } from 'vitest';
import { approverTeamMemberIdFromRoute, isRoutedToViewer, routeRequiresApproval } from './index';

/**
 * Every shape below was read out of production `phil_work_items.approval_route`
 * on 2026-09-04, with its row count. They are cases, not inventions.
 *
 * The rule the whole file protects: an unrouted item is routed to NOBODY, never
 * to everybody. 50 of 59 rows are unrouted, and reading them as "yours" is the
 * false claim this module exists to end.
 */

const TEAM_ID = '4740cda3-c601-4c06-b16a-4a1966a9e7ad';

// The four live pending_approval rows all carry exactly this shape.
const ROUTED = {
  via: 'operator_role',
  origin: 'phil-v3',
  proposedBy: 'assistant',
  capabilityKey: 'grants.submission',
  requiresApproval: true,
  approverTeamMemberId: TEAM_ID,
};

describe('approverTeamMemberIdFromRoute', () => {
  it('reads the approver from an operator_role route (4 live rows)', () => {
    expect(approverTeamMemberIdFromRoute(ROUTED)).toBe(TEAM_ID);
  });

  it('returns null for the queue_program_drafts shape (43 rows)', () => {
    expect(
      approverTeamMemberIdFromRoute({ mode: 'queue_program_drafts', origin: 'phil-v2' }),
    ).toBeNull();
  });

  it('returns null for the proposedBy-only shape (7 rows)', () => {
    expect(
      approverTeamMemberIdFromRoute({ origin: 'phil-v2', proposedBy: 'assistant' }),
    ).toBeNull();
  });

  it('returns null for the empty route (1 row)', () => {
    expect(approverTeamMemberIdFromRoute({})).toBeNull();
  });

  it('returns null for null, arrays and scalars rather than throwing', () => {
    expect(approverTeamMemberIdFromRoute(null)).toBeNull();
    expect(approverTeamMemberIdFromRoute(undefined)).toBeNull();
    expect(approverTeamMemberIdFromRoute([TEAM_ID])).toBeNull();
    expect(approverTeamMemberIdFromRoute('a-string')).toBeNull();
  });

  it('ignores a non-string or blank approver id', () => {
    expect(approverTeamMemberIdFromRoute({ approverTeamMemberId: 42 })).toBeNull();
    expect(approverTeamMemberIdFromRoute({ approverTeamMemberId: '   ' })).toBeNull();
  });
});

describe('routeRequiresApproval', () => {
  it('reads an explicit true', () => {
    expect(routeRequiresApproval(ROUTED)).toBe(true);
  });

  it('returns null, not false, when the route does not say', () => {
    // Absent must read as UNKNOWN. Defaulting it to false would let an older
    // row present itself as pre-approved.
    expect(routeRequiresApproval({ mode: 'queue_program_drafts' })).toBeNull();
    expect(routeRequiresApproval({})).toBeNull();
    expect(routeRequiresApproval(null)).toBeNull();
  });
});

describe('isRoutedToViewer', () => {
  it('matches the viewer named by the route', () => {
    expect(isRoutedToViewer(ROUTED, TEAM_ID)).toBe(true);
  });

  it('does not match a different team member', () => {
    expect(isRoutedToViewer(ROUTED, 'someone-else')).toBe(false);
  });

  it('is false for an unrouted item, which is routed to NOBODY', () => {
    expect(isRoutedToViewer({ mode: 'queue_program_drafts' }, TEAM_ID)).toBe(false);
  });

  it('is false when the viewer membership is unknown', () => {
    expect(isRoutedToViewer(ROUTED, null)).toBe(false);
    expect(isRoutedToViewer(ROUTED, undefined)).toBe(false);
    expect(isRoutedToViewer(ROUTED, '')).toBe(false);
  });
});
