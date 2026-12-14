/**
 * The typed package-version contract plus a tolerant normalizer.
 *
 * A package version is one append-only, immutable row recording a locked snapshot
 * of a grant application at the moment every required reviewer role had approved:
 * a monotonic version number (per application), a deterministic client-computed
 * hash of the answers snapshot (package_hash), the answers snapshot itself
 * (answers_snapshot), and a per-role decision snapshot (approval_summary). Rows
 * live in the loosely-typed table `grant_package_versions`; the history is DERIVED
 * by reading this table newest-first.
 *
 * `readPackageVersion` mirrors `readSubmission` / `readAuditEvent`: it never
 * throws, tolerates shape drift from an older or future writer, drops a row whose
 * `version` is not a finite non-negative integer, coerces a non-finite
 * `order_index` to 0, normalizes a malformed `answers_snapshot` / `approval_summary`
 * to null, normalizes a blank `locked_by` to null, and drops a row that is not an
 * object or is missing its `application_id` or `package_hash`. No `any`, no em
 * dashes.
 */

/** One normalized package-version row (read shape). */
export interface PackageVersion {
  id: string;
  applicationId: string;
  version: number;
  packageHash: string;
  /** null when the stored value was blank / absent. */
  lockedBy: string | null;
  lockedAt: string;
  /** Normalized to a plain object or null; malformed jsonb coerces to null. */
  answersSnapshot: Record<string, unknown> | null;
  /** Per-role decision snapshot; malformed jsonb coerces to null. */
  approvalSummary: Record<string, unknown> | null;
  orderIndex: number;
  createdAt: string;
}

/**
 * Insert shape written by the lock path. `id`, `created_at`, `updated_at`,
 * `locked_at` are DB-defaulted and `tenant_id` is a generated column, so none is
 * supplied here. Keys are the on-disk snake_case column names. `locked_by` is
 * stamped from the session inside the @api module.
 */
export interface PackageVersionInsert {
  application_id: string;
  nonprofit_id: string;
  version: number;
  package_hash: string;
  locked_by?: string | null;
  answers_snapshot?: Record<string, unknown> | null;
  approval_summary?: Record<string, unknown> | null;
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

/** Trimmed non-empty string, or null (for locked_by). */
function readNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Normalize a raw jsonb value to a plain object or null. A non-object, an array, a
 * string, or a number all coerce to null rather than surfacing a malformed shape.
 */
function readJsonObject(value: unknown): Record<string, unknown> | null {
  if (!isObject(value) || Array.isArray(value)) return null;
  return value;
}

/** Finite non-negative integer, or null when the value cannot be one. */
function readVersion(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < 0 || !Number.isInteger(value)) return null;
  return value;
}

/**
 * Tolerant reader for one `grant_package_versions` row. Returns null (dropped by
 * the caller) when the entry is not an object, when its `application_id` or its
 * `package_hash` is empty, or when its `version` is not a finite non-negative
 * integer, so shape drift never surfaces an unrenderable row. Accepts snake_case
 * or camelCase keys. Never throws.
 */
export function readPackageVersion(value: unknown): PackageVersion | null {
  if (!isObject(value) || Array.isArray(value)) return null;

  const applicationId = readString(value.application_id ?? value.applicationId).trim();
  if (applicationId.length === 0) return null;

  const packageHash = readString(value.package_hash ?? value.packageHash).trim();
  if (packageHash.length === 0) return null;

  const version = readVersion(value.version);
  if (version === null) return null;

  const orderIndexRaw = value.order_index ?? value.orderIndex;
  const orderIndex =
    typeof orderIndexRaw === 'number' && Number.isFinite(orderIndexRaw) ? orderIndexRaw : 0;

  return {
    id: readString(value.id),
    applicationId,
    version,
    packageHash,
    lockedBy: readNullableString(value.locked_by ?? value.lockedBy),
    lockedAt: readString(value.locked_at ?? value.lockedAt),
    answersSnapshot: readJsonObject(value.answers_snapshot ?? value.answersSnapshot),
    approvalSummary: readJsonObject(value.approval_summary ?? value.approvalSummary),
    orderIndex,
    createdAt: readString(value.created_at ?? value.createdAt),
  };
}

/**
 * Tolerant reader for an array of rows. Returns [] for null / non-array input and
 * drops any entry the single-row reader rejects. Never throws.
 */
export function readPackageVersions(value: unknown): PackageVersion[] {
  if (!Array.isArray(value)) return [];
  const rows: PackageVersion[] = [];
  for (const entry of value) {
    const row = readPackageVersion(entry);
    if (row) rows.push(row);
  }
  return rows;
}
