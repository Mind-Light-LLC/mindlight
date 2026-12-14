/**
 * Task bank types (TASK-BANK-001).
 *
 * Row types are written here by hand because the tables are created by
 * supabase/migrations/20261005170612_task_bank_foundation.sql, which is not
 * applied yet, so the generated `Database` type does not have them. Once the
 * founder applies the migration and `npm run types:supabase` regenerates,
 * replace these with `Database['public']['Tables'][...]['Row']`.
 *
 * Note: nonprofit ids are text in this database, not uuid.
 */

export const TASK_SCHEDULES = ['on_event', 'daily', 'weekly', 'monthly', 'on_request'] as const;
export type TaskSchedule = (typeof TASK_SCHEDULES)[number];

/** v1 shared templates run at suggest or approve only. There is no 'auto'. */
export const TASK_LEVELS = ['suggest', 'approve'] as const;
export type TaskLevel = (typeof TASK_LEVELS)[number];

export type TaskTemplateVisibility = 'private' | 'shared';
export type TaskTemplateReviewStatus =
  'draft' | 'checks_passed' | 'listed' | 'rejected' | 'retired';
/** `awaiting_approval`: the run staged work and waits on a person (20261020215503). */
export type TaskRunStatus =
  'queued' | 'running' | 'awaiting_approval' | 'delivered' | 'failed' | 'blocked' | 'cancelled';

/** Limits mirrored from the migration's CHECK constraints. */
export const TASK_TEMPLATE_LIMITS = {
  nameMin: 3,
  nameMax: 120,
  summaryMax: 500,
  instructionsMax: 8000,
  allowedActionsMax: 20,
  scheduleEventMax: 120,
  sizeUnitsMin: 1,
  sizeUnitsMax: 8,
} as const;

export interface TaskTemplateRow {
  id: string;
  author_nonprofit_id: string;
  author_user_id: string | null;
  name: string;
  summary: string;
  instructions: string;
  allowed_actions: string[];
  schedule: TaskSchedule;
  schedule_event: string | null;
  default_level: TaskLevel;
  size_units: number;
  /** Always 0 in v1: a CHECK forces it until paid listings clear counsel. */
  price_addon_cents: number;
  visibility: TaskTemplateVisibility;
  review_status: TaskTemplateReviewStatus;
  current_version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TaskInstallRow {
  id: string;
  nonprofit_id: string;
  template_id: string;
  pinned_version: number;
  level: TaskLevel;
  enabled: boolean;
  installed_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** What an author supplies. Visibility, review status and version are not theirs to set. */
export interface TaskTemplateDraft {
  authorNonprofitId: string;
  name: string;
  summary: string;
  instructions: string;
  allowedActions: string[];
  schedule: TaskSchedule;
  scheduleEvent?: string | null;
  /** Typed as string so a caller passing 'auto' is refused with a reason, not a type hole. */
  defaultLevel: string;
  sizeUnits?: number;
}

export interface InstallTemplateParams {
  nonprofitId: string;
  templateId: string;
  level: string;
}

export type TaskBankErrorCode =
  | 'invalid_draft'
  | 'invalid_level'
  | 'invalid_input'
  | 'signed_out'
  | 'forbidden'
  | 'not_found'
  | 'unexpected_shape'
  | 'database';

export class TaskBankError extends Error {
  constructor(
    message: string,
    readonly code: TaskBankErrorCode,
    readonly details: string | null = null,
  ) {
    super(message);
    this.name = 'TaskBankError';
  }
}

export interface TaskBankResult<T> {
  data: T | null;
  error: TaskBankError | null;
}

export function isTaskLevel(value: unknown): value is TaskLevel {
  return typeof value === 'string' && (TASK_LEVELS as readonly string[]).includes(value);
}

export function isTaskSchedule(value: unknown): value is TaskSchedule {
  return typeof value === 'string' && (TASK_SCHEDULES as readonly string[]).includes(value);
}

/** Every reason a draft would be refused, checked before any network call. Empty means valid. */
export function draftProblems(draft: TaskTemplateDraft): string[] {
  const l = TASK_TEMPLATE_LIMITS;
  const problems: string[] = [];
  const name = draft.name.trim();
  if (!draft.authorNonprofitId) problems.push('authorNonprofitId is required');
  if (name.length < l.nameMin || name.length > l.nameMax) {
    problems.push(`name must be ${l.nameMin} to ${l.nameMax} characters`);
  }
  if (draft.summary.length > l.summaryMax) problems.push(`summary is over ${l.summaryMax}`);
  if (!draft.instructions.trim() || draft.instructions.length > l.instructionsMax) {
    problems.push(`instructions must be 1 to ${l.instructionsMax} characters`);
  }
  if (draft.allowedActions.length > l.allowedActionsMax) {
    problems.push(`at most ${l.allowedActionsMax} allowed actions`);
  }
  if (draft.allowedActions.some((action) => !action.trim())) {
    problems.push('allowed actions must not be blank');
  }
  if (!isTaskSchedule(draft.schedule)) problems.push('schedule is not a known schedule');
  const event = draft.scheduleEvent ?? null;
  if (event !== null && (!event.trim() || event.length > l.scheduleEventMax)) {
    problems.push(`scheduleEvent must be 1 to ${l.scheduleEventMax} characters`);
  }
  if (!isTaskLevel(draft.defaultLevel)) {
    problems.push('defaultLevel must be suggest or approve');
  }
  const units = draft.sizeUnits ?? 1;
  if (!Number.isInteger(units) || units < l.sizeUnitsMin || units > l.sizeUnitsMax) {
    problems.push(`sizeUnits must be a whole number ${l.sizeUnitsMin} to ${l.sizeUnitsMax}`);
  }
  return problems;
}
