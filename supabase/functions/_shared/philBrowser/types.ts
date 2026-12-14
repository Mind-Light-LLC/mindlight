/**
 * Phil browser tasks (cell G4): the job payload, the rows the handler reads,
 * and the runner contract shared with G3 (infra/aws/lambda/philBrowserRunner).
 *
 * Design: docs/engineering/PHIL_COMPUTER_USE_DESIGN.md sections 3 and 4.
 * Tables: 20261202010715_phil_browser_sites_and_steps.sql (G1).
 * Pure types and constants, no I/O. No `any`, no em dashes.
 */

export const BROWSER_TASK_KIND = 'browser_task' as const;

/** Default off. The handler refuses every job until this env flag is on. */
export const PHIL_BROWSER_JOBS_FLAG = 'PHIL_BROWSER_JOBS_ENABLED' as const;

/** The governed verb for a saved portal draft (design section 3). */
export const PORTAL_SAVE_DRAFT_VERB = 'portal.save_draft' as const;

/**
 * The execution rail a portal draft is recorded on. NOT in today's
 * `governed_actions_execution_rail_check` (internal_db, stripe_connect,
 * quickbooks_online, resend_email, blackbaud): the insert fails until a
 * follow-up migration adds it, so draft mode fails closed before the runner is
 * ever called. Recording a portal write as `internal_db` would be untrue.
 */
export const PORTAL_EXECUTION_RAIL = 'agentcore_browser' as const;

/** The quota label the shared Phil meter records (claim_agent_credit). */
export const BROWSER_TASK_METER_ACTION = 'phil_browser_task' as const;

/** Runner contract cap (G3 request.mjs MAX_STEPS_CAP). */
export const RUNNER_MAX_STEPS_CAP = 40;

export type BrowserMode = 'read' | 'draft';
export type ApproverRole = 'grants_lead' | 'aor';
export type FieldValue = string | number | boolean | null;
export type FieldMap = Record<string, FieldValue>;

/** `phil_jobs.payload` for `job_type = 'browser_task'`. */
export interface BrowserTaskPayload {
  siteId: string;
  goal: string;
  mode: BrowserMode;
  startUrl: string;
  answerKeys: string[] | null;
  workItemId: string | null;
  /** Phil's proposed values for a draft; a person approves or edits them first. */
  proposedFieldMap: FieldMap | null;
  maxSteps: number;
}

/** The slice of `phil_browser_portals` the handler reads. */
export interface PortalRow {
  portal_key: string;
  display_name: string;
  domains: string[];
  approver_role: ApproverRole;
  mode_ceiling: BrowserMode;
  terms_review_status: 'pending' | 'passed' | 'failed';
  deleted_at: string | null;
}

/** The slice of `phil_browser_sites` the handler reads. */
export interface SiteRow {
  id: string;
  nonprofit_id: string;
  portal_key: string;
  mode_ceiling: BrowserMode;
  credential_ref: string | null;
  status: 'active' | 'paused' | 'retired';
  deleted_at: string | null;
}

/** The slice of a `phil_work_items` row the draft gate reads. */
export interface WorkItemRow {
  id: string;
  nonprofit_id: string;
  status: string;
  draft_action: Record<string, unknown> | null;
  approved_by: string | null;
  approved_at: string | null;
  approval_route: Record<string, unknown> | null;
  decided_out_of_route: boolean;
}

export interface PortalCredential {
  username: string;
  password: string;
}

// ---------------------------------------------------------------------------
// Runner contract (G3). Keep these names exact.
// ---------------------------------------------------------------------------

export interface RunnerRequest {
  job_id: string;
  nonprofit_id: string;
  session_id: string;
  mode: BrowserMode;
  site: { portal_key: string; domains: string[]; login_path: string | null };
  start_url: string;
  goal: string;
  field_map: FieldMap | null;
  answer_keys: string[] | null;
  credential: PortalCredential | null;
  max_steps: number;
}

export type RunnerStatus = 'done' | 'handoff' | 'refused' | 'error' | 'step_limit';

export type StepAction =
  | 'navigate'
  | 'read_page'
  | 'sign_in'
  | 'fill_field'
  | 'upload_file'
  | 'click'
  | 'save_draft'
  | 'handoff'
  | 'stop';

export type StepOutcome = 'ok' | 'refused' | 'error' | 'handoff';

export interface RunnerStep {
  step_no: number;
  action: StepAction;
  target_role: string | null;
  target_name: string | null;
  url: string;
  outcome: StepOutcome;
  refusal_reason: string | null;
  screenshot_key: string | null;
  model_call_id: string | null;
}

export interface RunnerHandoff {
  reason: string;
  url: string;
  control_name: string | null;
}

export interface RunnerResponse {
  status: RunnerStatus;
  answer: Record<string, unknown> | null;
  steps: RunnerStep[];
  /** Steps the runner returned that the audit table cannot hold, dropped and counted. */
  droppedSteps: number;
  handoff: RunnerHandoff | null;
  usage: Record<string, unknown>;
}

/** One `phil_browser_steps` insert. Append only. */
export type StepInsertRow = {
  nonprofit_id: string;
  site_id: string;
  job_id: string;
  governed_action_id: string | null;
  session_id: string;
  step_no: number;
  action: StepAction;
  target_role: string | null;
  target_name: string | null;
  url: string;
  outcome: StepOutcome;
  refusal_reason: string | null;
  screenshot_key: string | null;
  model_call_id: string | null;
};

/** Why a job was refused before or by the runner. Stable codes, never values. */
export type RefusalCode =
  | 'browser_jobs_disabled'
  | 'invalid_payload'
  | 'site_not_found'
  | 'site_not_active'
  | 'portal_not_found'
  | 'portal_terms_not_passed'
  | 'mode_above_site_ceiling'
  | 'mode_above_portal_ceiling'
  | 'start_url_not_allowed'
  | 'approval_not_found'
  | 'approval_mismatch'
  | 'approval_declined'
  | 'approval_invalid_field_map'
  | 'approval_not_by_aor'
  | 'already_saved'
  | 'no_aor_route'
  | 'plan_limit_reached'
  | 'credential_unavailable'
  | 'draft_receipt_unavailable'
  | 'runner_refused';
