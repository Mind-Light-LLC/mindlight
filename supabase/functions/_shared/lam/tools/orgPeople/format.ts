/**
 * Plain wording for the Organization and people change cards (area cell
 * PHIL-EDIT-ORG-PEOPLE). Each function turns one stored value into the words a
 * person reads on the "from -> to" approval card. Pure. No `any`, no em dashes.
 */

import type { ChangeScalar } from '../../../world-model/registry/staleCheck.ts';

function isBlank(value: ChangeScalar): boolean {
  return value === null || (typeof value === 'string' && value.trim() === '');
}

/** Free text, or "Empty". */
export function plainText(value: ChangeScalar): string {
  return isBlank(value) ? 'Empty' : String(value);
}

/** A team member's standing: Active or Inactive (pending is an open invitation). */
export function memberStatus(value: ChangeScalar): string {
  if (isBlank(value)) return 'No status';
  const labels: Record<string, string> = {
    active: 'Active',
    inactive: 'Inactive',
    pending: 'Invited, not joined yet',
  };
  return labels[String(value)] ?? String(value);
}

/** A task's status in plain words, matching `nonprofit_member_tasks_status_check`. */
export function taskStatus(value: ChangeScalar): string {
  if (isBlank(value)) return 'No status';
  const labels: Record<string, string> = {
    open: 'Open',
    in_progress: 'In progress',
    pending_approval: 'Waiting for approval',
    done: 'Done',
    cancelled: 'Cancelled',
  };
  return labels[String(value)] ?? String(value);
}
