import {
  queryPrograms,
  queryWorkspaceGrants,
  queryDonationsSummary,
  queryProgramRollups,
  queryOrgRollup,
  type StructuredQueryResult,
  type StructuredProgram,
  type StructuredGrant,
  type DonationsSummary,
  type StructuredProgramRollup,
  type StructuredOrgRollup,
} from '@api';

/**
 * Read-only structured grounding for Phil's v2 dashboard tactical runtime.
 *
 * Assembles the Wave 0 structured query path (`src/api/domains/intelligence/
 * structuredQuery.ts`, exported via `@api`) into a single typed, nonprofit_id-
 * scoped bundle that a Phil turn can be grounded in. This is the seam the Spine
 * command bar (`spine-view-ui`) and the dashboard call to build the same bundle.
 *
 * Strictly read-only by construction: it calls ONLY the five `@api` query
 * functions, never `assistantActions`, never `phil_work_item`, never a write.
 * Reads do not require a work item (governance gate is for writes only).
 *
 * PII guard: the bundle carries donation aggregates only. The Wave 0 path
 * enforces a column allowlist (`DONATION_SUMMARY_COLUMNS`) and never returns
 * donor identity fields; this module adds no donor-identifying field on top.
 * The colocated test asserts the assembled bundle contains no donor email,
 * name, id, or payment id.
 *
 * Tolerant: a single failed query yields a `partialErrors` entry, not a throw,
 * so the tactical turn proceeds (ungrounded or partially grounded) and falls
 * back to document RAG behavior unchanged.
 *
 * v2 only. This module is consumed by the v2 dashboard tactical path
 * (`assistantSession.ts` -> `intelligenceApi.tacticalAgent`) via the existing
 * `sourceContext` field; it introduces no v1 reference.
 */

/** Stable key under which the bundle is serialized into `sourceContext`. */
export const PHIL_STRUCTURED_GROUNDING_SOURCE_KEY = 'structured_record' as const;

/** Default cap on how many program / grant / rollup rows ride into prompt context. */
export const PHIL_STRUCTURED_GROUNDING_DEFAULT_LIMIT = 25;

/** One per-source read failure, surfaced for observability. Never thrown. */
export type PhilStructuredGroundingPartialError = {
  source: string;
  message: string;
};

/** Read-only structured grounding for one nonprofit, assembled for a Phil turn. */
export type PhilStructuredGrounding = {
  nonprofitId: string;
  programs: StructuredProgram[];
  grants: StructuredGrant[];
  donations: DonationsSummary | null;
  programRollups: StructuredProgramRollup[];
  orgRollup: StructuredOrgRollup | null;
  /**
   * True when any collection was capped to respect Phil's token budget.
   * Counts below reflect the full (pre-cap) set so the turn can be honest.
   */
  truncated: boolean;
  counts: {
    programs: number;
    grants: number;
    programRollups: number;
  };
  /** Per-source read errors surfaced for observability; never throws. */
  partialErrors: PhilStructuredGroundingPartialError[];
};

/**
 * Injectable read surface. Defaults to the real `@api` Wave 0 functions; the
 * colocated test supplies fakes so it never depends on a live Supabase client
 * or an `@api` module mock. Read-only: every member returns an envelope, never
 * mutates, never writes.
 */
export type StructuredGroundingReader = {
  queryPrograms: (nonprofitId: string) => Promise<StructuredQueryResult<StructuredProgram[]>>;
  queryWorkspaceGrants: (nonprofitId: string) => Promise<StructuredQueryResult<StructuredGrant[]>>;
  queryDonationsSummary: (nonprofitId: string) => Promise<StructuredQueryResult<DonationsSummary>>;
  queryProgramRollups: (
    nonprofitId: string,
  ) => Promise<StructuredQueryResult<StructuredProgramRollup[]>>;
  queryOrgRollup: (nonprofitId: string) => Promise<StructuredQueryResult<StructuredOrgRollup>>;
};

const DEFAULT_READER: StructuredGroundingReader = {
  queryPrograms,
  queryWorkspaceGrants,
  queryDonationsSummary,
  queryProgramRollups,
  queryOrgRollup,
};

export type FetchPhilStructuredGroundingOptions = {
  /** Override the read surface (tests inject fakes). Defaults to `@api`. */
  reader?: StructuredGroundingReader;
  /** Per-collection row cap to bound prompt-context payload. Defaults to 25. */
  limit?: number;
};

const toErrorMessage = (error: Error | null): string =>
  error?.message?.trim() || 'unknown read error';

/**
 * Resolve one query envelope into either a value or a `partialErrors` entry.
 * Never throws: a rejected promise is coerced into an error entry so one bad
 * source cannot abort the turn.
 */
async function resolveSource<T>(
  source: string,
  run: () => Promise<StructuredQueryResult<T>>,
  fallback: T,
  partialErrors: PhilStructuredGroundingPartialError[],
): Promise<T> {
  try {
    const { data, error } = await run();
    if (error) {
      partialErrors.push({ source, message: toErrorMessage(error) });
      return fallback;
    }
    return data ?? fallback;
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    partialErrors.push({ source, message: message.trim() || 'threw' });
    return fallback;
  }
}

/**
 * Fetch the read-only structured record bundle for one nonprofit.
 *
 * Read-only: calls only the Wave 0 `@api` query functions. No writes, no work
 * item, no `assistantActions`. Tolerant: a single failed query yields a
 * `partialErrors` entry, not a throw. Bounded: each collection is capped to
 * `limit` rows for prompt-context safety, while `counts` reports the full size.
 *
 * Empty or non-member input is valid: the Wave 0 functions run under the
 * caller's user context and respect RLS, so a non-member gets empty data or an
 * error, and the bundle returns empty collections rather than failing.
 */
export async function fetchPhilStructuredGrounding(
  nonprofitId: string,
  options: FetchPhilStructuredGroundingOptions = {},
): Promise<PhilStructuredGrounding> {
  const reader = options.reader ?? DEFAULT_READER;
  const limit =
    Number.isFinite(options.limit) && (options.limit as number) > 0
      ? Math.floor(options.limit as number)
      : PHIL_STRUCTURED_GROUNDING_DEFAULT_LIMIT;

  const partialErrors: PhilStructuredGroundingPartialError[] = [];
  const trimmedId = nonprofitId?.trim() ?? '';

  if (!trimmedId) {
    return {
      nonprofitId: '',
      programs: [],
      grants: [],
      donations: null,
      programRollups: [],
      orgRollup: null,
      truncated: false,
      counts: { programs: 0, grants: 0, programRollups: 0 },
      partialErrors: [{ source: 'nonprofitId', message: 'missing nonprofit id' }],
    };
  }

  // Concurrent reads. The Wave 0 rollup functions internally re-derive from
  // programs / donations, so we accept the small redundant fetch in exchange
  // for parallelism and not re-implementing their derivation here (the spec
  // forbids editing or duplicating the Wave 0 module).
  const [programsAll, grantsAll, donations, programRollupsAll, orgRollup] = await Promise.all([
    resolveSource('programs', () => reader.queryPrograms(trimmedId), [], partialErrors),
    resolveSource('grants', () => reader.queryWorkspaceGrants(trimmedId), [], partialErrors),
    resolveSource(
      'donations',
      () => reader.queryDonationsSummary(trimmedId),
      null as DonationsSummary | null,
      partialErrors,
    ),
    resolveSource('programRollups', () => reader.queryProgramRollups(trimmedId), [], partialErrors),
    resolveSource(
      'orgRollup',
      () => reader.queryOrgRollup(trimmedId),
      null as StructuredOrgRollup | null,
      partialErrors,
    ),
  ]);

  const programs = programsAll.slice(0, limit);
  const grants = grantsAll.slice(0, limit);
  const programRollups = programRollupsAll.slice(0, limit);
  const truncated =
    programs.length < programsAll.length ||
    grants.length < grantsAll.length ||
    programRollups.length < programRollupsAll.length;

  return {
    nonprofitId: trimmedId,
    programs,
    grants,
    donations,
    programRollups,
    orgRollup,
    truncated,
    counts: {
      programs: programsAll.length,
      grants: grantsAll.length,
      programRollups: programRollupsAll.length,
    },
    partialErrors,
  };
}

/**
 * Merge a structured grounding bundle into an existing `sourceContext` object
 * under the stable `structured_record` key, without mutating the input. Used by
 * the v3 tactical entry (`requestPhilTacticalShapedForClient` in
 * `assistantSession`) so both the bundle and any caller-supplied
 * `sourceContext` (e.g. `program_workspace`, `jobId`) coexist. Read-only and
 * side-effect free.
 */
export function withStructuredGroundingSourceContext(
  sourceContext: Record<string, unknown> | null | undefined,
  grounding: PhilStructuredGrounding,
): Record<string, unknown> {
  return {
    ...(sourceContext ?? {}),
    [PHIL_STRUCTURED_GROUNDING_SOURCE_KEY]: grounding,
  };
}
