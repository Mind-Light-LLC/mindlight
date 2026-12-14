/**
 * The editable fields of Phil's grants edits, and how each staged value is
 * checked before it is written. The model's args are untrusted: a value that
 * does not fit its column is refused with a plain reason and nothing is written.
 *
 * Columns and constraints verified live on 2026-11-25 (cell schema-attestation):
 *   nonprofit_grant_applications: status text (no CHECK), reminder_date
 *     timestamptz, amount_awarded numeric, assignee_id uuid (FK
 *     nonprofit_team.id), notes text.
 *   grant_application_milestones: title text not null, description text,
 *     due_date date, owner_profile_id uuid, status text CHECK in
 *     (pending, in_progress, done, skipped).
 *
 * Pure. No `any`, no em dashes.
 */

export type FieldValue = string | number | null;
/** Both arms carry both keys, so either can be read without union narrowing. */
export type Parsed<T> =
  { ok: true; value: T; message?: undefined } | { ok: false; message: string; value?: undefined };

export interface FieldSpec {
  readonly key: string;
  readonly label: string;
  readonly parse: (raw: unknown) => Parsed<FieldValue>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const ok = (value: FieldValue): Parsed<FieldValue> => ({ ok: true, value });
const bad = (message: string): Parsed<FieldValue> => ({ ok: false, message });

function money(raw: unknown): Parsed<FieldValue> {
  if (raw === null || raw === '') return ok(null);
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  if (!Number.isFinite(n) || n < 0) return bad('must be a dollar amount of zero or more');
  return ok(Math.round(n * 100) / 100);
}

function day(raw: unknown): Parsed<FieldValue> {
  if (raw === null || raw === '') return ok(null);
  if (typeof raw !== 'string') return bad('must be a date like 2026-03-01');
  const m = DAY.exec(raw.trim());
  if (!m) return bad('must be a date like 2026-03-01');
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (date.getUTCMonth() !== Number(m[2]) - 1) return bad('is not a real calendar date');
  return ok(raw.trim());
}

function id(raw: unknown): Parsed<FieldValue> {
  if (raw === null || raw === '') return ok(null);
  if (typeof raw !== 'string' || !UUID.test(raw.trim())) return bad('is not a valid id');
  return ok(raw.trim());
}

function text(max: number, required: boolean) {
  return (raw: unknown): Parsed<FieldValue> => {
    if (raw === null || (typeof raw === 'string' && raw.trim() === '')) {
      return required ? bad('cannot be empty') : ok(null);
    }
    if (typeof raw !== 'string') return bad('must be text');
    const trimmed = raw.trim();
    return trimmed.length > max ? bad(`must be ${max} characters or fewer`) : ok(trimmed);
  };
}

function oneOf(allowed: readonly string[]) {
  return (raw: unknown): Parsed<FieldValue> =>
    typeof raw === 'string' && allowed.includes(raw.trim())
      ? ok(raw.trim())
      : bad(`must be one of: ${allowed.join(', ')}`);
}

export const APPLICATION_STATUSES = [
  'saved',
  'loi',
  'in_progress',
  'in_review',
  'submitted',
  'awarded',
  'declined',
  'dismissed',
] as const;

export const MILESTONE_STATUSES = ['pending', 'in_progress', 'done', 'skipped'] as const;

const STATUS_FIELD: FieldSpec = {
  key: 'status',
  label: 'Stage',
  parse: oneOf(APPLICATION_STATUSES),
};
const DEADLINE_FIELD: FieldSpec = { key: 'reminder_date', label: 'Deadline', parse: day };
const OWNER_FIELD: FieldSpec = { key: 'assignee_id', label: 'Owner', parse: id };

/** The fields each application tool may write: one kind of change per tool. */
export const APPLICATION_TOOL_FIELDS: Readonly<Record<string, readonly FieldSpec[]>> = {
  grant_application_set_status: [STATUS_FIELD],
  grant_application_set_deadline: [DEADLINE_FIELD],
  grant_application_set_owner: [OWNER_FIELD],
  grant_application_update: [
    { key: 'amount_awarded', label: 'Amount awarded', parse: money },
    { key: 'notes', label: 'Notes', parse: text(4000, false) },
  ],
};

export const MILESTONE_FIELDS: readonly FieldSpec[] = [
  { key: 'status', label: 'Status', parse: oneOf(MILESTONE_STATUSES) },
  { key: 'due_date', label: 'Due date', parse: day },
  { key: 'title', label: 'Milestone', parse: text(200, true) },
  { key: 'owner_profile_id', label: 'Owner', parse: id },
  { key: 'description', label: 'Notes', parse: text(2000, false) },
];

/** The same fields, minus status: a new milestone always starts as pending. */
export const NEW_MILESTONE_FIELDS: readonly FieldSpec[] = MILESTONE_FIELDS.filter(
  (field) => field.key !== 'status',
);

/**
 * The column patch for the fields the staged args actually carry. A key that is
 * absent (or undefined) is left alone; null clears a nullable column. The first
 * value that does not fit refuses the whole edit.
 */
export function buildPatch(
  payload: Record<string, unknown>,
  fields: readonly FieldSpec[],
): Parsed<Record<string, FieldValue>> {
  const patch: Record<string, FieldValue> = {};
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(payload, field.key)) continue;
    const raw = payload[field.key];
    if (raw === undefined) continue;
    const parsed = field.parse(raw);
    if (!parsed.ok) return { ok: false, message: `${field.label} ${parsed.message}.` };
    patch[field.key] = parsed.value;
  }
  return { ok: true, value: patch };
}

/** A trimmed record id from the staged args, or empty when missing or malformed. */
export function recordId(raw: unknown): string {
  return typeof raw === 'string' && UUID.test(raw.trim()) ? raw.trim() : '';
}
