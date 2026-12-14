/**
 * The named approver, with an escalation window (T408; decided 2026-09-13).
 *
 * A work item whose `approval_route` names an approver may be decided ONLY by
 * that team member until `escalation_at` passes. After it, any member at the
 * approver floor may decide, and the decision is recorded as out of route with
 * a reason. An item whose route names nobody keeps the tier floor alone, which
 * is what every item carried before this rule existed (3 pending rows on
 * 2026-09-16, none named), so nothing already staged becomes undecidable.
 *
 * Pure: the three decision handlers in `philGovernanceActionHandlers.ts` call
 * `decideNamedApproverGate` with the row and the caller's membership and act on
 * the answer; `20260917055333_named_approver_window.sql` holds the same rule as
 * the `phil_work_items_update` policy for a direct PostgREST write. The two
 * must stay in lockstep; the test pins this side case by case.
 *
 * Domain facts, not model facts: the window is a number about how long a small
 * organization can wait on one person, and the default is 48 hours.
 */

/** The escalation window when a route carries none. Hours. */
export const DEFAULT_ESCALATION_WINDOW_HOURS = 48;

/** Windows a route may carry (the Routing tab offers these). */
const WINDOW_CHOICES_HOURS: ReadonlySet<number> = new Set([24, 48, 72]);

/** The slice of a work item row the rule reads. */
export interface NamedApproverRow {
  approval_route: Record<string, unknown> | null;
  escalation_at: string | null;
  status?: string | null;
}

/** The slice of the caller's membership the rule reads. */
export interface DecidingMember {
  /** `nonprofit_team.id`, the value `approverTeamMemberId` is compared with. */
  id: string;
}

export type NamedApproverDecision =
  | { allowed: true; via: 'unrouted' | 'named_approver' }
  | { allowed: true; via: 'escalated'; reason: string }
  | {
      allowed: false;
      reason: 'named_approver_only';
      approverTeamMemberId: string;
      escalationAt: string | null;
    };

const cleanString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The team member a route names, or '' when it names nobody. */
export function namedApproverOf(route: Record<string, unknown> | null | undefined): string {
  return cleanString(route?.approverTeamMemberId);
}

/**
 * Whether `member` may decide `row` now. Never reads the tier floor: the caller
 * has already required it (`requireOperatorAccess(..., 'approver')`), and this
 * rule only narrows within it.
 */
export function decideNamedApproverGate(
  row: NamedApproverRow,
  member: DecidingMember,
  now: Date = new Date(),
): NamedApproverDecision {
  const named = namedApproverOf(row.approval_route);
  if (!named) return { allowed: true, via: 'unrouted' };
  if (named === member.id) return { allowed: true, via: 'named_approver' };
  const escalationAt = cleanString(row.escalation_at);
  const closesAt = escalationAt ? Date.parse(escalationAt) : Number.NaN;
  if (Number.isFinite(closesAt) && now.getTime() >= closesAt) {
    return {
      allowed: true,
      via: 'escalated',
      reason: `The named approver's window closed at ${new Date(closesAt).toISOString()}; decided by another approver.`,
    };
  }
  return {
    allowed: false,
    reason: 'named_approver_only',
    approverTeamMemberId: named,
    escalationAt: escalationAt || null,
  };
}

/** The client-safe refusal. Names no ids. */
export function namedApproverRefusalMessage(
  decision: Extract<NamedApproverDecision, { allowed: false }>,
): string {
  if (!decision.escalationAt) {
    return 'This is routed to a named approver; only they can decide it.';
  }
  const closes = new Date(decision.escalationAt);
  const stamp = Number.isNaN(closes.getTime()) ? decision.escalationAt : closes.toUTCString();
  return `This is routed to a named approver until ${stamp}; after that, any approver can decide it.`;
}

/**
 * The window's close for an item staged now. `windowHours` comes from the route
 * (`metadata.window_hours` on `org_capability_routes`); anything outside the
 * offered choices falls back to the default rather than to a bare number.
 */
export function escalationAtFor(stagedAt: Date, windowHours: unknown): string {
  const hours =
    typeof windowHours === 'number' && WINDOW_CHOICES_HOURS.has(windowHours)
      ? windowHours
      : DEFAULT_ESCALATION_WINDOW_HOURS;
  return new Date(stagedAt.getTime() + hours * 60 * 60 * 1000).toISOString();
}

/**
 * The columns a decision writes on top of the status change, so every handler
 * records an out-of-route decision the same way and never clears one.
 */
export function decisionColumnsFor(
  decision: NamedApproverDecision,
): { decided_out_of_route: true; decided_out_of_route_reason: string } | Record<string, never> {
  if (decision.allowed && decision.via === 'escalated') {
    return { decided_out_of_route: true, decided_out_of_route_reason: decision.reason };
  }
  return {};
}
