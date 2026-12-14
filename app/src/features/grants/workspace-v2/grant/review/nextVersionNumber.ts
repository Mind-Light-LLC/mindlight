/**
 * The next monotonic version number for a grant application package.
 *
 * Pure, never throws, no React, no `any`. Given the existing version rows (in any
 * order), returns max(version) + 1, or 1 when there are none. Non-finite or
 * negative version values are ignored. This is the OPTIMISTIC client compute used
 * to preview the version a lock will mint; the DB unique index on
 * `(application_id, version)` is the final authority, so a concurrent collision
 * surfaces as an insert error and the reviewer retries (recomputing N + 1).
 */

/** Compute the next version from the existing rows. Returns 1 when there are none. */
export function nextVersionNumber(existing: readonly { version: number }[]): number {
  let max = 0;
  for (const row of existing) {
    const value = row.version;
    if (typeof value === 'number' && Number.isFinite(value) && value > max) {
      max = value;
    }
  }
  return max + 1;
}
