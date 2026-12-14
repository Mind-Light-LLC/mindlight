import { isTaskLevel, isTaskSchedule } from './taskBankTypes';
import type { TaskInstallRow, TaskTemplateRow } from './taskBankTypes';

/**
 * Shape guards for rows read from the not-yet-typed task bank tables. A row
 * that does not match is reported as `unexpected_shape` by the caller, never
 * silently dropped or coerced.
 */

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function str(value: unknown): value is string {
  return typeof value === 'string';
}
function strOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}
function int(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

export const TEMPLATE_COLUMNS =
  'id, author_nonprofit_id, author_user_id, name, summary, instructions, allowed_actions, schedule, schedule_event, default_level, size_units, price_addon_cents, visibility, review_status, current_version, created_at, updated_at, deleted_at';

export const INSTALL_COLUMNS =
  'id, nonprofit_id, template_id, pinned_version, level, enabled, installed_by, created_at, updated_at, deleted_at';

export function toTemplateRow(value: unknown): TaskTemplateRow | null {
  if (!isRecord(value)) return null;
  const v = value;
  const actions = v.allowed_actions;
  if (
    !str(v.id) ||
    !str(v.author_nonprofit_id) ||
    !strOrNull(v.author_user_id) ||
    !str(v.name) ||
    !str(v.summary) ||
    !str(v.instructions) ||
    !Array.isArray(actions) ||
    !actions.every(str) ||
    !isTaskSchedule(v.schedule) ||
    !strOrNull(v.schedule_event) ||
    !isTaskLevel(v.default_level) ||
    !int(v.size_units) ||
    !int(v.price_addon_cents) ||
    (v.visibility !== 'private' && v.visibility !== 'shared') ||
    !str(v.review_status) ||
    !int(v.current_version) ||
    !str(v.created_at) ||
    !str(v.updated_at) ||
    !strOrNull(v.deleted_at)
  ) {
    return null;
  }
  return value as unknown as TaskTemplateRow;
}

export function toInstallRow(value: unknown): TaskInstallRow | null {
  if (!isRecord(value)) return null;
  const v = value;
  if (
    !str(v.id) ||
    !str(v.nonprofit_id) ||
    !str(v.template_id) ||
    !int(v.pinned_version) ||
    !isTaskLevel(v.level) ||
    typeof v.enabled !== 'boolean' ||
    !strOrNull(v.installed_by) ||
    !str(v.created_at) ||
    !str(v.updated_at) ||
    !strOrNull(v.deleted_at)
  ) {
    return null;
  }
  return value as unknown as TaskInstallRow;
}

/** Parse every row or none: one malformed row fails the whole read. */
export function toRows<T>(data: unknown, parse: (row: unknown) => T | null): T[] | null {
  if (!Array.isArray(data)) return null;
  const rows: T[] = [];
  for (const raw of data) {
    const row = parse(raw);
    if (!row) return null;
    rows.push(row);
  }
  return rows;
}

/** A counted run row, as far as usage needs it. */
export interface UsageRunRow {
  units: number;
  counted: boolean;
  status: string;
  created_at: string;
}

export function toUsageRunRow(value: unknown): UsageRunRow | null {
  if (!isRecord(value)) return null;
  const v = value;
  if (!int(v.units) || typeof v.counted !== 'boolean' || !str(v.status) || !str(v.created_at)) {
    return null;
  }
  return { units: v.units, counted: v.counted, status: v.status, created_at: v.created_at };
}
