/**
 * @module lib/approvalRoute
 *
 * Reading `phil_work_items.approval_route`. Pure: no React, no fetch, no
 * feature imports.
 *
 * WHY THIS EXISTS. The approval spine already resolves WHO must approve a
 * Phil-staged action and writes it into `approval_route`, and nothing has ever
 * read it back. Measured against production on 2026-09-04: all 59 work items
 * carry an `approval_route`, and exactly ONE carries `assigned_to`. Of the four
 * items currently `pending_approval`, all four name an approver in the route
 * and NONE has `assigned_to` set.
 *
 * That is the whole "waiting on YOUR approval is org-scoped" defect. The route
 * is not missing and the resolution is not broken; the reader simply never
 * looked. This module is the reader.
 *
 * TWO IDENTITY SPACES, AND THEY ARE NOT INTERCHANGEABLE. `approverTeamMemberId`
 * is a `nonprofit_team.id`. `phil_work_items.assigned_to` is a `profiles.id`
 * (verified by foreign key). A caller comparing one to the other gets silence,
 * not an error, which is the failure mode this docblock exists to prevent.
 * `nonprofit_team.profile_id` is the bridge.
 *
 * SHAPES OBSERVED IN PRODUCTION. The column is JSONB and its shape varies by
 * the origin that wrote it, so every read is defensive:
 *   {}                                                        1 row
 *   { mode, origin }                                         43 rows
 *   { origin, proposedBy }                                    7 rows
 *   { via: 'operator_role', approverTeamMemberId, ... }        4 rows
 * Only the last names an approver. The others return null, which means "not
 * routed to a person", NOT "routed to everyone".
 */

/** A route object as the column returns it. Anything else is treated as absent. */
function asRecord(route: unknown): Record<string, unknown> | null {
  if (!route || typeof route !== 'object' || Array.isArray(route)) return null;
  return route as Record<string, unknown>;
}

/**
 * The `nonprofit_team.id` this item is routed to, or null when it is routed to
 * nobody in particular.
 *
 * Null is a real answer and callers must not read it as "anyone may approve":
 * 50 of 59 production rows are unrouted because they predate operator-role
 * routing, and showing them to a person as THEIRS is the exact false claim this
 * module was written to end.
 */
export function approverTeamMemberIdFromRoute(route: unknown): string | null {
  const record = asRecord(route);
  if (!record) return null;
  const raw = record.approverTeamMemberId;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Whether the route itself says approval is required.
 *
 * Absent means UNKNOWN, not "no approval needed", so this returns null rather
 * than false. A caller that wants a boolean must decide what unknown means for
 * its own surface; defaulting it here would let an older row read as
 * pre-approved.
 */
export function routeRequiresApproval(route: unknown): boolean | null {
  const record = asRecord(route);
  if (!record) return null;
  const raw = record.requiresApproval;
  return typeof raw === 'boolean' ? raw : null;
}

/**
 * Is this item routed to THIS viewer?
 *
 * False for an unrouted item, and false when the viewer's team membership is
 * unknown. Both are deliberate: without a positive match there is no honest
 * basis for the word "your".
 */
export function isRoutedToViewer(
  route: unknown,
  viewerTeamMemberId: string | null | undefined,
): boolean {
  if (!viewerTeamMemberId) return false;
  const approver = approverTeamMemberIdFromRoute(route);
  return approver !== null && approver === viewerTeamMemberId;
}
