/**
 * Plain wording for the grants "from -> to" change rows. Pure, no I/O, no
 * `any`, no em dashes. A value the formatter does not recognise is shown as is
 * rather than hidden, so the approver always sees what will be written.
 */

import type { ChangeScalar } from '../../world-model/registry/staleCheck.ts';

const APPLICATION_STATUS_LABELS: Readonly<Record<string, string>> = {
  saved: 'Researching',
  loi: 'Letter of inquiry',
  in_progress: 'Drafting',
  in_review: 'In review',
  submitted: 'Submitted',
  awarded: 'Awarded',
  declined: 'Declined',
  dismissed: 'Passed on',
};

const MILESTONE_STATUS_LABELS: Readonly<Record<string, string>> = {
  pending: 'Not started',
  in_progress: 'In progress',
  done: 'Done',
  skipped: 'Skipped',
};

function isBlank(value: ChangeScalar): boolean {
  return value === null || (typeof value === 'string' && value.trim() === '');
}

/** US dollars, or "Not set". Numeric columns can arrive as numbers or numeric strings. */
export function dollars(value: ChangeScalar): string {
  if (isBlank(value)) return 'Not set';
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return String(value);
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

// prettier-ignore
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** A date or timestamp as "Mar 1, 2026" (calendar date only), or "No date". */
export function calendarDate(value: ChangeScalar): string {
  if (isBlank(value)) return 'No date';
  const text = String(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return text;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${month} ${Number(match[3])}, ${match[1]}` : text;
}

/** The pipeline stage in the board's own words. */
export function applicationStatus(value: ChangeScalar): string {
  if (isBlank(value)) return 'No stage';
  return APPLICATION_STATUS_LABELS[String(value)] ?? String(value);
}

/** The milestone status in plain words. */
export function milestoneStatus(value: ChangeScalar): string {
  if (isBlank(value)) return 'No status';
  return MILESTONE_STATUS_LABELS[String(value)] ?? String(value);
}

/** Free text, or "Empty". */
export function plainText(value: ChangeScalar): string {
  return isBlank(value) ? 'Empty' : String(value);
}

/**
 * A teammate reference. The row stores an id, not a name, and a change row only
 * sees the stored value, so the card shows a short id rather than guessing a name.
 */
export function teammate(value: ChangeScalar): string {
  if (isBlank(value)) return 'Nobody';
  return `Teammate ${String(value).slice(0, 8)}`;
}
