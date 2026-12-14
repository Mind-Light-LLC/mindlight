/**
 * Pure row builders for a browser task (cell G4): steps, the draft approval
 * and "ready for your click" work items, and the result notice. No I/O. No `any`, no em dashes.
 */

import { isOnPortalDomains } from './guards.ts';
import {
  type BrowserTaskPayload,
  type FieldMap,
  type PortalRow,
  type RunnerHandoff,
  type RunnerStep,
  type SiteRow,
  type StepInsertRow,
} from './types.ts';

/** The capability a portal draft routes through (Team > Routing offers it). */
export const GRANTS_LEAD_CAPABILITY = 'grants.submission' as const;
/**
 * The capability an AOR route must be configured under. Federal portals need
 * the organization's AOR by name, so the operator-role fallback never stands in
 * for one; until an org routes this key, federal drafts are refused.
 */
export const AOR_CAPABILITY = 'grants.aor' as const;

export interface StepContext {
  nonprofitId: string;
  siteId: string;
  jobId: string;
  sessionId: string;
  governedActionId: string | null;
}

/** Every returned step, append only. Amber save steps link to the governed receipt. */
export function buildStepRows(steps: readonly RunnerStep[], ctx: StepContext): StepInsertRow[] {
  return steps.map((s) => ({
    nonprofit_id: ctx.nonprofitId,
    site_id: ctx.siteId,
    job_id: ctx.jobId,
    governed_action_id: s.action === 'save_draft' ? ctx.governedActionId : null,
    session_id: ctx.sessionId,
    step_no: s.step_no,
    action: s.action,
    target_role: s.target_role,
    target_name: s.target_name,
    url: s.url,
    outcome: s.outcome,
    refusal_reason: s.refusal_reason,
    screenshot_key: s.screenshot_key,
    model_call_id: s.model_call_id,
  }));
}

/** A `phil_work_items` insert this module writes. Alias, so it satisfies Record<string, unknown>. */
export type BrowserWorkItemInsert = {
  id: string;
  nonprofit_id: string;
  assistant_key: 'phil';
  capability_key: string;
  title: string;
  description: string;
  status: 'pending_approval';
  priority: 'normal' | 'high';
  draft_action: Record<string, unknown>;
  approval_route: Record<string, unknown>;
  trace: Record<string, unknown>;
  requested_by: string;
  assigned_to: string | null;
  escalation_at?: string;
};

export type RouteResolution =
  | {
      kind: 'routed';
      approvalRoute: Record<string, unknown>;
      escalationAt: string;
      approverProfileId: string;
    }
  | { kind: 'unrouted' }
  | { kind: 'refused'; code: 'no_aor_route' };

function routeColumns(
  route: RouteResolution,
): Pick<BrowserWorkItemInsert, 'approval_route' | 'assigned_to'> & { escalation_at?: string } {
  if (route.kind !== 'routed') {
    return { approval_route: { mode: 'human_approval_required' }, assigned_to: null };
  }
  return {
    approval_route: { mode: 'human_approval_required', ...route.approvalRoute },
    assigned_to: route.approverProfileId,
    escalation_at: route.escalationAt,
  };
}

export interface ItemContext {
  id: string;
  nonprofitId: string;
  jobId: string;
  requestedBy: string;
  task: BrowserTaskPayload;
  site: SiteRow;
  portal: PortalRow;
  route: RouteResolution;
  now: Date;
}

function capabilityFor(portal: PortalRow): string {
  return portal.approver_role === 'aor' ? AOR_CAPABILITY : GRANTS_LEAD_CAPABILITY;
}

/**
 * The draft a named approver decides. Every field Phil would type is shown and
 * editable before approval (AI-derived structures rule); approving runs nothing
 * by itself (`executable: false`), the resumed job does.
 */
export function buildDraftApprovalItem(ctx: ItemContext): BrowserWorkItemInsert {
  const fieldMap: FieldMap = ctx.task.proposedFieldMap ?? {};
  const count = Object.keys(fieldMap).length;
  return {
    id: ctx.id,
    nonprofit_id: ctx.nonprofitId,
    assistant_key: 'phil',
    capability_key: capabilityFor(ctx.portal),
    title: `Approve a draft on ${ctx.portal.display_name}`.slice(0, 200),
    description:
      `Phil will type ${count} field${count === 1 ? '' : 's'} into ${ctx.portal.display_name} ` +
      'and save a draft. Nothing is submitted: you click Submit in the portal yourself. ' +
      'Check or edit every value before you approve.',
    status: 'pending_approval',
    priority: 'normal',
    draft_action: {
      kind: 'phil_browser_draft',
      executable: false,
      site_id: ctx.site.id,
      portal_key: ctx.portal.portal_key,
      start_url: ctx.task.startUrl,
      goal: ctx.task.goal,
      field_map: fieldMap,
      source_job_id: ctx.jobId,
    },
    ...routeColumns(ctx.route),
    trace: {
      origin: 'phil_browser_task',
      jobId: ctx.jobId,
      approverRole: ctx.portal.approver_role,
      stagedAt: ctx.now.toISOString(),
    },
    requested_by: ctx.requestedBy,
  };
}

/**
 * "Ready for your click": the runner stopped at a control only a person may
 * use (a commit word, MFA, a captcha). Opens the portal page; executes nothing.
 */
export function buildHandoffItem(
  ctx: ItemContext & { handoff: RunnerHandoff; sessionId: string },
): BrowserWorkItemInsert {
  const url = isOnPortalDomains(ctx.handoff.url, ctx.portal.domains)
    ? ctx.handoff.url
    : ctx.task.startUrl;
  const control = ctx.handoff.control_name ? ` (${ctx.handoff.control_name})` : '';
  return {
    id: ctx.id,
    nonprofit_id: ctx.nonprofitId,
    assistant_key: 'phil',
    capability_key: capabilityFor(ctx.portal),
    title: `Ready for your click on ${ctx.portal.display_name}`.slice(0, 200),
    description:
      `Phil stopped and needs you${control}: ${ctx.handoff.reason} ` +
      `Open ${url} in your own browser to continue.`,
    status: 'pending_approval',
    priority: 'high',
    draft_action: {
      kind: 'phil_browser_handoff',
      executable: false,
      site_id: ctx.site.id,
      portal_key: ctx.portal.portal_key,
      url,
      reason: ctx.handoff.reason,
      control_name: ctx.handoff.control_name,
      session_id: ctx.sessionId,
      source_job_id: ctx.jobId,
    },
    ...routeColumns(ctx.route),
    trace: {
      origin: 'phil_browser_task',
      jobId: ctx.jobId,
      sessionId: ctx.sessionId,
      stagedAt: ctx.now.toISOString(),
    },
    requested_by: ctx.requestedBy,
  };
}
