/**
 * Pure reducer from the append-only approval event log to the current per-role
 * state plus an overall readiness signal.
 *
 * For each reviewer role it keeps the latest event by (`createdAt`, then
 * `orderIndex`), so a re-sign that changes a role's decision supersedes the earlier
 * one in the derived state while both rows remain in the immutable history. The
 * overall readiness signal is `approved` when every required role has approved,
 * `changes_requested` when any required role has requested changes or rejected, and
 * `pending` otherwise. Pure, never throws, no React, no `any`.
 */

import type { ApprovalEvent, ApprovalDecision, ReviewerRole } from '@api';
import { REVIEWER_ROLES, REQUIRED_REVIEWER_ROLES } from './approvalRoleModel';

/** Overall readiness derived from the required roles' latest decisions. */
export type ReadinessSignal = 'approved' | 'changes_requested' | 'pending';

/** The latest derived state for one reviewer role. */
export interface RoleState {
  role: ReviewerRole;
  /** Latest decision for this role, or null when the role has not signed off. */
  decision: ApprovalDecision | null;
  /** Latest note for this role; '' when none. */
  lastNote: string;
  /** ISO timestamp of the latest event for this role, or null when none. */
  lastEventAt: string | null;
}

/** The full derived approval state: per-role latest plus overall readiness. */
export interface ApprovalState {
  perRole: Record<ReviewerRole, RoleState>;
  readiness: ReadinessSignal;
}

/** True when `candidate` is at or after `winning` by (createdAt, orderIndex). */
function isLater(
  candidate: { createdAt: string; orderIndex: number },
  winning: { createdAt: string; orderIndex: number },
): boolean {
  if (candidate.createdAt !== winning.createdAt) {
    return candidate.createdAt > winning.createdAt;
  }
  return candidate.orderIndex >= winning.orderIndex;
}

/**
 * Reduce the event list to the current per-role state and overall readiness.
 * Events for roles outside the known set are ignored.
 */
export function reduceApprovalEvents(events: ApprovalEvent[]): ApprovalState {
  const perRole = {} as Record<ReviewerRole, RoleState>;
  const winningOrder = {} as Record<ReviewerRole, number>;
  for (const role of REVIEWER_ROLES) {
    perRole[role] = { role, decision: null, lastNote: '', lastEventAt: null };
    winningOrder[role] = 0;
  }

  for (const event of events) {
    const state = perRole[event.reviewerRole];
    if (!state) continue;
    const candidate = { createdAt: event.createdAt, orderIndex: event.orderIndex };
    const isFirst = state.lastEventAt === null;
    if (
      isFirst ||
      isLater(candidate, {
        createdAt: state.lastEventAt as string,
        orderIndex: winningOrder[event.reviewerRole],
      })
    ) {
      state.decision = event.decision;
      state.lastNote = event.note;
      state.lastEventAt = event.createdAt;
      winningOrder[event.reviewerRole] = event.orderIndex;
    }
  }

  return { perRole, readiness: deriveReadiness(perRole) };
}

/** Derive the overall readiness from the per-role latest decisions. */
function deriveReadiness(perRole: Record<ReviewerRole, RoleState>): ReadinessSignal {
  let allApproved = true;
  for (const role of REQUIRED_REVIEWER_ROLES) {
    const decision: ApprovalDecision | null = perRole[role]?.decision ?? null;
    if (decision === 'changes_requested' || decision === 'rejected') {
      return 'changes_requested';
    }
    if (decision !== 'approved') {
      allApproved = false;
    }
  }
  return allApproved ? 'approved' : 'pending';
}
