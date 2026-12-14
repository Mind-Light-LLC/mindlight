/**
 * The typed submission contract plus a tolerant normalizer.
 *
 * A submission is one row recording that a grant application package was sent out:
 * how it went (method), when (submitted_at), an optional funder confirmation number,
 * and a deterministic client-computed hash of the answers snapshot at record time
 * (package_hash). Recording is human-driven; there is no portal integration and no
 * storage of the exported binary. Rows live in the loosely-typed table
 * `grant_submissions`; the history is DERIVED by reading this table newest-first.
 *
 * `readSubmission` mirrors `readAuditEvent`: it never throws, tolerates shape drift
 * from an older or future writer, coerces an unknown `method` to the catch-all
 * `'other'`, normalizes an absent or blank `confirmation_number` and a blank
 * `actor_id` to null, coerces a non-finite `order_index` to 0, and drops a row that
 * is not an object or is missing its `application_id` or `package_hash`. No `any`,
 * no em dashes.
 */

/** Submission method. An unknown value coerces to the catch-all `'other'`. */
export type SubmissionMethod = 'grants_gov' | 'portal' | 'email' | 'mail' | 'other';

const METHOD_VALUES: ReadonlySet<string> = new Set<SubmissionMethod>([
  'grants_gov',
  'portal',
  'email',
  'mail',
  'other',
]);

/** One normalized submission row (read shape). */
export interface Submission {
  id: string;
  applicationId: string;
  /** Unknown value coerced to 'other' (the catch-all bucket). */
  method: SubmissionMethod;
  submittedAt: string;
  /** null when the funder returned none, or the stored value was blank / absent. */
  confirmationNumber: string | null;
  packageHash: string;
  /** null when the stored actor was blank or absent. */
  actorId: string | null;
  orderIndex: number;
  createdAt: string;
}

/**
 * Insert shape written by the record path. `id`, `created_at`, `updated_at` are
 * DB-defaulted and `tenant_id` is a generated column, so none is supplied here.
 * Keys are the on-disk snake_case column names. `submitted_at` is DB-defaulted when
 * omitted; `actor_id` is stamped from the session inside the @api module.
 */
export interface SubmissionInsert {
  application_id: string;
  nonprofit_id: string;
  method: SubmissionMethod;
  submitted_at?: string;
  confirmation_number?: string | null;
  package_hash: string;
  actor_id?: string | null;
  order_index?: number;
}

/** True for a non-null object (arrays included; callers narrow further). */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** String field, or a fallback when absent or not a string. */
function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** Coerce a value to a known method, defaulting to the catch-all 'other'. */
function readMethod(value: unknown): SubmissionMethod {
  return typeof value === 'string' && METHOD_VALUES.has(value)
    ? (value as SubmissionMethod)
    : 'other';
}

/** Trimmed non-empty string, or null (for confirmation_number and actor_id). */
function readNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Tolerant reader for one `grant_submissions` row. Returns null (dropped by the
 * caller) when the entry is not an object, or when its `application_id` or its
 * `package_hash` is empty, so shape drift never surfaces an unrenderable row.
 * Accepts snake_case or camelCase keys. Never throws.
 */
export function readSubmission(value: unknown): Submission | null {
  if (!isObject(value) || Array.isArray(value)) return null;

  const applicationId = readString(value.application_id ?? value.applicationId).trim();
  if (applicationId.length === 0) return null;

  const packageHash = readString(value.package_hash ?? value.packageHash).trim();
  if (packageHash.length === 0) return null;

  const orderIndexRaw = value.order_index ?? value.orderIndex;
  const orderIndex =
    typeof orderIndexRaw === 'number' && Number.isFinite(orderIndexRaw) ? orderIndexRaw : 0;

  return {
    id: readString(value.id),
    applicationId,
    method: readMethod(value.method),
    submittedAt: readString(value.submitted_at ?? value.submittedAt),
    confirmationNumber: readNullableString(value.confirmation_number ?? value.confirmationNumber),
    packageHash,
    actorId: readNullableString(value.actor_id ?? value.actorId),
    orderIndex,
    createdAt: readString(value.created_at ?? value.createdAt),
  };
}

/**
 * Tolerant reader for an array of rows. Returns [] for null / non-array input and
 * drops any entry the single-row reader rejects. Never throws.
 */
export function readSubmissions(value: unknown): Submission[] {
  if (!Array.isArray(value)) return [];
  const rows: Submission[] = [];
  for (const entry of value) {
    const row = readSubmission(entry);
    if (row) rows.push(row);
  }
  return rows;
}
