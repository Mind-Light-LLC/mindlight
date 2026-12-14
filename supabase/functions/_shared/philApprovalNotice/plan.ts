/**
 * Who hears about a work item that waits for a decision, and when (Edge / Deno).
 * Pure: no I/O. The sweep (`sweep.ts`) reads the rows and writes what this plans.
 *
 * Until 2026-12-01 nothing told anyone. An item became `pending_approval`, the
 * named approver (T408, `philNamedApprover.ts`) was the only person allowed to
 * decide it, and they learned of it only by opening the board. `escalation_at`
 * was read by the decision gate and nothing else, so a window that closed
 * changed who MAY decide without telling anyone they now could.
 *
 * The rule, read off the existing policy (`philNamedApprover.ts`), not invented:
 *   - A routed item belongs to its named approver: they get one notice.
 *   - Once `escalation_at` passes, any member at the approver floor may decide
 *     it: every other active member at that floor gets one notice.
 *   - An unrouted item is decided at the approver floor alone, so every active
 *     member at that floor gets one notice.
 *   - Nobody reachable (the named member gone, or no one at the floor) is never
 *     a silent drop: it becomes one governance event the board can show.
 *
 * Idempotency lives in the keys: one notice per item, per state, per person
 * (`work_item:<id>:pending_approval`, `work_item:<id>:escalated`, unique on
 * `phil_notifications (nonprofit_id, user_id, dedupe_key)`), and one event per
 * item per action name. Domain facts, not model facts. No `any`, no em dashes.
 */

import { namedApproverOf } from '../philNamedApprover.ts';
import { OPERATOR_ROLE_RANK } from '../philOperatorRoleRank.ts';

export type ApprovalNoticeState = 'pending_approval' | 'escalated';

/** The slice of a `phil_work_items` row the plan reads. */
export interface PendingItem {
  id: string;
  nonprofit_id: string;
  title: string | null;
  approval_route: Record<string, unknown> | null;
  escalation_at: string | null;
}

/** The slice of a `nonprofit_team` row the plan reads. Active rows only. */
export interface TeamMember {
  id: string;
  nonprofit_id: string;
  profile_id: string | null;
  role: string | null;
  operator_role: string | null;
}

export interface PlannedNotice {
  workItemId: string;
  nonprofitId: string;
  userId: string;
  state: ApprovalNoticeState;
  dedupeKey: string;
  title: string;
  body: string;
  urgency: 'action' | 'urgent';
  linkPath: string;
}

export type ApprovalEventName = 'work_item_approver_unreachable' | 'work_item_escalated';

export interface PlannedEvent {
  workItemId: string;
  nonprofitId: string;
  actionName: ApprovalEventName;
  payload: Record<string, unknown>;
  routeSnapshot: Record<string, unknown>;
}

export interface ApprovalPlan {
  notices: PlannedNotice[];
  events: PlannedEvent[];
}

/** Where a notice opens: the workspace home, where staged items wait. */
const APPROVAL_LINK_PATH = '/dashboard?tab=home';

const FLOOR_RANK = OPERATOR_ROLE_RANK.approver;
const TITLE_MAX = 140;

/** `membership.ts` `mapLegacyRoleToOperatorRole`, kept pure so the plan reads no I/O module. */
function legacyOperatorRole(role: string | null): string {
  switch ((role ?? '').trim().toLowerCase()) {
    case 'owner':
    case 'founder':
      return 'owner';
    case 'admin':
    case 'executive_director':
      return 'admin';
    case 'board_chair':
    case 'board_member':
      return 'approver';
    case 'volunteer':
    case 'guest':
      return 'viewer';
    default:
      return 'operator';
  }
}

/** The member's effective operator role, as `getEffectiveOperatorRole` reads it. */
function effectiveRole(member: Pick<TeamMember, 'role' | 'operator_role'>): string {
  return member.operator_role || legacyOperatorRole(member.role);
}

/** True when the member may decide an item at the approver floor. */
export function atApproverFloor(member: Pick<TeamMember, 'role' | 'operator_role'>): boolean {
  return (OPERATOR_ROLE_RANK[effectiveRole(member)] ?? 0) >= FLOOR_RANK;
}

export const noticeKey = (workItemId: string, state: ApprovalNoticeState): string =>
  `work_item:${workItemId}:${state}`;

const clip = (text: string, max: number): string => {
  const flat = text.replace(/—|–/g, ', ').replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}.`;
};

function noticeFor(item: PendingItem, userId: string, state: ApprovalNoticeState): PlannedNotice {
  const what = clip(item.title?.trim() || 'A staged change', 100);
  const escalated = state === 'escalated';
  return {
    workItemId: item.id,
    nonprofitId: item.nonprofit_id,
    userId,
    state,
    dedupeKey: noticeKey(item.id, state),
    title: clip(
      escalated ? `${what} is open to any approver now` : `${what} needs your approval`,
      TITLE_MAX,
    ),
    body: escalated
      ? 'The named approver has not decided it and their window has closed, so any approver can decide it now. Nothing happens until someone approves it in the workspace.'
      : 'Phil staged this and it is waiting for a decision. Nothing happens until it is approved in the workspace.',
    urgency: escalated ? 'urgent' : 'action',
    linkPath: APPROVAL_LINK_PATH,
  };
}

const routeOf = (item: PendingItem): Record<string, unknown> => item.approval_route ?? {};

function windowClosed(item: PendingItem, now: Date): boolean {
  const at = item.escalation_at ? Date.parse(item.escalation_at) : Number.NaN;
  return Number.isFinite(at) && now.getTime() >= at;
}

/** One distinct person per profile at the approver floor, in a stable order. */
function floorProfiles(members: readonly TeamMember[], except: string | null): string[] {
  const out = new Set<string>();
  for (const m of members) {
    const profile = m.profile_id?.trim();
    if (profile && profile !== except && atApproverFloor(m)) out.add(profile);
  }
  return [...out].sort();
}

/**
 * Plan every notice and event the current state owes. Callers drop what was
 * already written (by key) before writing, so a plan may repeat on every sweep.
 */
export function planApprovalNotices(
  items: readonly PendingItem[],
  membersByOrg: ReadonlyMap<string, readonly TeamMember[]>,
  now: Date,
): ApprovalPlan {
  const notices: PlannedNotice[] = [];
  const events: PlannedEvent[] = [];
  for (const item of items) {
    const members = membersByOrg.get(item.nonprofit_id) ?? [];
    const named = namedApproverOf(item.approval_route);
    const unreachable = (reason: string) =>
      events.push({
        workItemId: item.id,
        nonprofitId: item.nonprofit_id,
        actionName: 'work_item_approver_unreachable',
        payload: { reason, namedApproverTeamMemberId: named || null },
        routeSnapshot: routeOf(item),
      });

    if (!named) {
      const floor = floorProfiles(members, null);
      if (floor.length === 0) unreachable('no_member_at_approver_floor');
      for (const userId of floor) notices.push(noticeFor(item, userId, 'pending_approval'));
      continue;
    }

    const namedProfile = members.find((m) => m.id === named)?.profile_id?.trim() || null;
    if (namedProfile) notices.push(noticeFor(item, namedProfile, 'pending_approval'));
    else unreachable('named_approver_not_an_active_member_with_a_profile');

    if (!windowClosed(item, now)) continue;
    const others = floorProfiles(members, namedProfile);
    for (const userId of others) notices.push(noticeFor(item, userId, 'escalated'));
    events.push({
      workItemId: item.id,
      nonprofitId: item.nonprofit_id,
      actionName: 'work_item_escalated',
      payload: {
        escalationAt: item.escalation_at,
        namedApproverTeamMemberId: named,
        notifiedProfileIds: others,
        reachable: others.length,
      },
      routeSnapshot: routeOf(item),
    });
  }
  return { notices, events };
}
