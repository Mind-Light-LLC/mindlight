/**
 * Phil program_health DB port interface (Edge / Deno runtime).
 *
 * The injectable seam that owns the skill's TWO reads so the skill body stays
 * pure derivation (mirrors financeHealth.port.ts). The skill only ever sees the
 * `ProgramHealthPort` interface; tests inject a fake (no live DB), and the
 * deployable entrypoint injects `createProgramHealthPort(serviceRoleClient)`
 * from `phil/lib/programHealthPort.ts`.
 *
 * Two reads, READ ONLY, both org-scoped by an explicit `nonprofit_id` filter
 * (RED-tier: the service-role key bypasses RLS, so a missing filter would leak
 * another org's programs):
 *   - the org's `nonprofit_programs` rows (the projection the spine builder
 *     reads: kpis + workspace_config ride as defensive jsonb),
 *   - the org's `program_surface_records` freshness stats (module id + last
 *     update per row), which power the "is anyone logging?" half of the pulse.
 *
 * The port never leaks a raw DB error: it throws a typed
 * `ProgramHealthPortError` with a fixed message; the skill catches it and
 * abstains. DB row types are hand-mirrored Edge types (the deliberate
 * Edge-mirror duplication), not imported from `src/`. No cross-runtime import.
 * No `any`. No em dashes.
 */

/**
 * One `nonprofit_programs` row, as the spine builder consumes it. `record` is
 * the snake_case projection handed to `buildProgramSpineFromRow`; the typed
 * fields are the ones the skill reads directly.
 */
export interface ProgramHealthRow {
  id: string;
  name: string;
  status: string | null;
  /** The full projected row (snake_case keys) the spine mirror lifts from. */
  record: Record<string, unknown>;
}

/** One `program_surface_records` freshness fact. */
export interface ProgramSurfaceRecordStat {
  programId: string;
  moduleId: string;
  updatedAt: string | null;
}

/** The injectable port. The skill depends only on this interface. */
export interface ProgramHealthPort {
  /** Load the org's programs. Empty-safe: no rows yields `[]`. */
  loadPrograms(nonprofitId: string): Promise<ProgramHealthRow[]>;
  /**
   * Load surface-record freshness facts for the given programs, org-scoped.
   * Empty-safe: a program with no records simply contributes nothing.
   */
  loadSurfaceRecordStats(
    nonprofitId: string,
    programIds: readonly string[],
  ): Promise<ProgramSurfaceRecordStat[]>;
}

/** Read a nullable string field (null when absent / empty / non-string). */
function toNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/**
 * Normalize one raw `nonprofit_programs` row. Pure; never throws. A row with no
 * usable id is dropped by the caller (an id is required to cite the pulse).
 */
export function normalizeProgramRow(raw: unknown): ProgramHealthRow | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === 'string' && row.id.trim().length > 0 ? row.id : '';
  if (id.length === 0) return null;
  const name = typeof row.name === 'string' && row.name.trim().length > 0 ? row.name.trim() : '';
  if (name.length === 0) return null;
  return { id, name, status: toNullableString(row.status), record: row };
}

/** Normalize one raw `program_surface_records` stat row. Pure; never throws. */
export function normalizeSurfaceStatRow(raw: unknown): ProgramSurfaceRecordStat | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const programId =
    typeof row.program_id === 'string' && row.program_id.trim().length > 0 ? row.program_id : '';
  const moduleId =
    typeof row.module_id === 'string' && row.module_id.trim().length > 0 ? row.module_id : '';
  if (programId.length === 0 || moduleId.length === 0) return null;
  return { programId, moduleId, updatedAt: toNullableString(row.updated_at) };
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the
 * raw DB error string, SQL, or any secret. The skill turns this into an abstain.
 */
export class ProgramHealthPortError extends Error {
  constructor() {
    super('program_health read failed');
    this.name = 'ProgramHealthPortError';
  }
}
