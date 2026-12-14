/**
 * Phil grant_search DB port (Edge / Deno runtime).
 *
 * The injectable seam that owns ALL of the skill's I/O so the skill body is pure
 * mapping. The skill only ever sees the `GrantSearchPort` interface; tests inject
 * a fake (no live DB, no live embedding API), and the deployable entrypoint
 * injects `createGrantSearchPort(serviceRoleClient)`.
 *
 * Two reads:
 *   1. `matchGrants` calls the hardened, jurisdiction-aware RPC
 *      `match_grant_opportunities_for_nonprofit(p_nonprofit_id text, p_match_count,
 *      p_include_all_countries, p_include_loose_matches)`. That RPC resolves the
 *      org's STORED `nonprofits.embedding` server-side and scores grants by cosine
 *      similarity in one DB roundtrip, so the skill passes ONLY `nonprofitId` and
 *      makes NO embedding-API call and NO chat-LLM call. EXECUTE is granted to
 *      `service_role`; the call belongs inside the Edge function.
 *   2. `loadLedger` reads `nonprofit_mission` (one row) + active `nonprofit_pillars`
 *      (archived_at / deleted_at NULL) so the skill can cite the Ledger driver.
 *      Empty-safe: a missing row yields `mission: null` / `pillars: []`.
 *
 * The port clamps `matchCount` to `[1, 200]` and never leaks the raw DB error or
 * any secret: it throws a typed `GrantSearchPortError` with a fixed message; the
 * skill catches it and abstains.
 *
 * DB row types are hand-mirrored Edge types (the deliberate Edge-mirror
 * duplication), not imported from `src/`. No cross-runtime import. No `any`.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

import type { GrantPipelineSnapshot } from './grantBlocks.io.ts';
import type { GrantLearningSummary } from './grantLearning.io.ts';

export type { GrantPipelineSnapshot };

/**
 * Open-status workspace grant pipeline statuses. Kept in lockstep with the
 * `list_open_grants` catalog handler (`world-model/registry/catalog.ts`) so the
 * metric block's pipeline count never drifts from that read tool. If the catalog
 * list changes, change this to match.
 */
const OPEN_GRANT_STATUSES: readonly string[] = [
  'discovered',
  'saved',
  'researching',
  'in_progress',
  'draft',
  'drafting',
  'in_review',
  'reviewing',
  'submitted',
  'pending',
  'reporting',
];

/**
 * The org's own `nonprofits` record: the fallback grounding driver when the
 * Mission Ledger is empty. The live DB (attested 2026-08-11) shows the ledger
 * holds ONE mission row across all orgs while `nonprofits.description` and the
 * `embedding` the match RPC actually reads are broadly populated, so an empty
 * ledger must fall back to this record instead of refusing to match.
 */
export interface OrgRecordSnapshot {
  rowId: string;
  name: string;
  missionStatement: string | null;
  description: string | null;
  tagline: string | null;
  /**
   * Fields the LIVE scan grounds a web query in when the org has no Mission Ledger,
   * which is 627 of 629 organizations (measured on prod 2026-08-19). Population on
   * the same read: description 629/629, website_url 619/629, city+state 613/629,
   * ntee_code 321/629, mission_statement 320/629, tagline 2/629. Nullable because a
   * fallback that assumes a column is filled is the fallback failing the same way
   * the ledger already does.
   */
  websiteUrl: string | null;
  city: string | null;
  state: string | null;
  nteeCode: string | null;
  /** True when `nonprofits.embedding` (the vector the match RPC reads) is present. */
  hasEmbedding: boolean;
}

/** Mission + pillars snapshot the skill cites. `mission` null when no row exists. */
export interface LedgerSnapshot {
  /** nonprofit_mission row id + the fields used to phrase the rationale; null when absent. */
  mission: {
    rowId: string;
    missionStatement: string | null;
    primaryPopulation: string | null;
    geographicScope: string | null;
  } | null;
  /** Active nonprofit_pillars rows (id + description) for a pillar-level driver citation. */
  pillars: Array<{ rowId: string; description: string | null }>;
}

/** One row as returned by the RPC (the subset the skill consumes), already normalized. */
export interface GrantMatchRow {
  id: string;
  title: string;
  funderName: string;
  similarity: number;
  /** grant_opportunities.hidden_requirements jsonb (array of requirement entries). */
  hiddenRequirements: unknown;
}

/** Arguments to the RPC call. `matchCount` is clamped to `[1, 200]` by the port. */
export interface MatchGrantsArgs {
  nonprofitId: string;
  matchCount: number;
  includeAllCountries: boolean;
  includeLooseMatches: boolean;
}

/** The injectable port. The skill depends only on this interface. */
export interface GrantSearchPort {
  /** Read the org's Mission Ledger snapshot (mission + pillars). Empty-safe. */
  loadLedger(nonprofitId: string): Promise<LedgerSnapshot>;
  /**
   * Read the org's own `nonprofits` record (the empty-ledger fallback driver).
   * Optional so a fake port or older caller need not implement it; the skill
   * treats an absent method or a null row as "no fallback" and abstains with
   * the active-voice copy instead of matching ungrounded.
   */
  loadOrgRecord?(nonprofitId: string): Promise<OrgRecordSnapshot | null>;
  /** Call the hardened jurisdiction-aware RPC. Returns rows ordered by similarity DESC. */
  matchGrants(args: MatchGrantsArgs): Promise<GrantMatchRow[]>;
  /**
   * Read the org's open-grant pipeline snapshot (count + soonest deadline + summed
   * amount requested) from `nonprofit_grant_applications`, matching the `list_open_grants`
   * catalog filter. Empty-safe: no open grants yields a zero snapshot. Optional so
   * a fake port (and older callers) need not implement it; the skill treats an
   * absent method the same as a null snapshot (metric stripped, not fabricated).
   */
  loadPipeline?(nonprofitId: string): Promise<GrantPipelineSnapshot>;
  /**
   * Load the org's PII-free grant-outcome learning signal for the secondary
   * re-rank (the learn-read-back). Optional and present ONLY when the learning
   * flag is ON: a fake port, an older caller, or a flag-OFF turn omits it, and the
   * skill then skips the re-rank entirely (byte-identical ordering). Fail-soft by
   * contract: the summary is empty on any read miss, never throwing.
   */
  loadLearningSignal?(nonprofitId: string): Promise<GrantLearningSummary>;
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the raw
 * DB error string, SQL, or any secret. The skill turns this into an abstain.
 */
export class GrantSearchPortError extends Error {
  constructor(stage: 'match' | 'ledger' | 'pipeline' | 'org') {
    super(`grant_search ${stage} read failed`);
    this.name = 'GrantSearchPortError';
  }
}

/** RPC name + the hard ceiling on requested rows (RPC default is 200). */
const RPC_NAME = 'match_grant_opportunities_for_nonprofit';
const MATCH_COUNT_MAX = 200;
const MATCH_COUNT_MIN = 1;

/** Clamp an arbitrary requested count into `[1, 200]`; non-finite falls back to the max. */
export function clampMatchCount(requested: number): number {
  if (!Number.isFinite(requested)) return MATCH_COUNT_MAX;
  const floored = Math.floor(requested);
  if (floored < MATCH_COUNT_MIN) return MATCH_COUNT_MIN;
  if (floored > MATCH_COUNT_MAX) return MATCH_COUNT_MAX;
  return floored;
}

/** Read a string field from an unknown row, defaulting to '' (never throws). */
function readString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? value : '';
}

/** Read a finite number field, defaulting to 0 (an absent embedding yields 0.0 similarity). */
function readNumber(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * Format a stored deadline (ISO date string) into a bounded YYYY-MM-DD display
 * string. Returns null for a missing or unparseable value so the metric caption
 * stays honest. Pure; never throws.
 */
export function formatDeadline(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * Reduce raw `nonprofit_grant_applications` open-grant rows into a `GrantPipelineSnapshot`.
 * Pure and defensive: sums finite `amount_requested`, counts rows, and picks the
 * soonest non-null deadline. Exported so the real port and tests share one path.
 */
export function summarizePipeline(rows: unknown): GrantPipelineSnapshot {
  const list = Array.isArray(rows) ? rows : [];
  let totalRequested = 0;
  let soonest: string | null = null;
  for (const raw of list) {
    const row = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    totalRequested += readNumber(row, 'amount_requested');
    const deadline = formatDeadline(row.deadline);
    if (deadline && (soonest === null || deadline < soonest)) soonest = deadline;
  }
  return { openCount: list.length, soonestDeadline: soonest, totalRequested };
}

/**
 * Normalize one raw RPC row (snake_case, untyped jsonb) into the typed
 * `GrantMatchRow` subset the skill consumes. Pure; defensive; never throws.
 * Exported so the real port and tests share one normalization path.
 */
export function normalizeRpcRow(raw: unknown): GrantMatchRow {
  const row = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    id: readString(row, 'id'),
    title: readString(row, 'title'),
    funderName: readString(row, 'funder_name'),
    similarity: readNumber(row, 'similarity'),
    hiddenRequirements: row.hidden_requirements ?? null,
  };
}

/**
 * Real port over the service-role client. Both reads fail closed into a typed,
 * non-leaking error; the skill catches it and abstains.
 */
export function createGrantSearchPort(
  client: SupabaseClient,
  learningPort: {
    loadGrantLearningSignal(nonprofitId: string): Promise<GrantLearningSummary>;
  } | null = null,
): GrantSearchPort {
  return {
    // Present ONLY when a learningPort is injected (flag ON), so the skill's
    // optional-method check skips the re-rank when it is absent (flag OFF).
    ...(learningPort
      ? {
          loadLearningSignal: (nonprofitId: string): Promise<GrantLearningSummary> =>
            learningPort.loadGrantLearningSignal(nonprofitId),
        }
      : {}),

    async loadLedger(nonprofitId: string): Promise<LedgerSnapshot> {
      // deleted_at filter added 2026-08-11: "the ledger is empty" must mean no
      // LIVE row, or a soft-deleted mission would keep claiming the driver.
      const missionResult = await client
        .from('nonprofit_mission')
        .select('id, mission_statement, primary_population, geographic_scope')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .maybeSingle();
      if (missionResult.error) throw new GrantSearchPortError('ledger');

      const pillarsResult = await client
        .from('nonprofit_pillars')
        .select('id, description')
        .eq('nonprofit_id', nonprofitId)
        .is('archived_at', null)
        .is('deleted_at', null)
        .order('display_order', { ascending: true });
      if (pillarsResult.error) throw new GrantSearchPortError('ledger');

      const missionRow = missionResult.data as {
        id: string;
        mission_statement: string | null;
        primary_population: string | null;
        geographic_scope: string | null;
      } | null;

      const pillarRows = (pillarsResult.data ?? []) as Array<{
        id: string;
        description: string | null;
      }>;

      return {
        mission: missionRow
          ? {
              rowId: missionRow.id,
              missionStatement: missionRow.mission_statement,
              primaryPopulation: missionRow.primary_population,
              geographicScope: missionRow.geographic_scope,
            }
          : null,
        pillars: pillarRows.map((p) => ({ rowId: p.id, description: p.description })),
      };
    },

    async loadOrgRecord(nonprofitId: string): Promise<OrgRecordSnapshot | null> {
      // The embedding column rides along only so `hasEmbedding` can be honest
      // in the no-match copy; the vector itself is discarded here. This read
      // runs only on the rare empty-ledger / empty-match paths.
      const { data, error } = await client
        .from('nonprofits')
        // ONE literal string, never a concatenation: supabase-js parses this at the
        // TYPE level, so `'a, b' + 'c'` degrades the row type to GenericStringError.
        .select(
          'id, name, mission_statement, description, tagline, embedding, website_url, city, state, ntee_code',
        )
        .eq('id', nonprofitId)
        .maybeSingle();
      if (error) throw new GrantSearchPortError('org');
      if (!data) return null;
      const row = data as {
        id: string;
        name: string | null;
        mission_statement: string | null;
        description: string | null;
        tagline: string | null;
        embedding: unknown;
        website_url: string | null;
        city: string | null;
        state: string | null;
        ntee_code: string | null;
      };
      const name = typeof row.name === 'string' ? row.name.trim() : '';
      return {
        rowId: row.id,
        name: name.length > 0 ? name : 'this organization',
        missionStatement: row.mission_statement,
        description: row.description,
        tagline: row.tagline,
        websiteUrl: row.website_url,
        city: row.city,
        state: row.state,
        nteeCode: row.ntee_code,
        hasEmbedding: row.embedding !== null && row.embedding !== undefined,
      };
    },

    async matchGrants(args: MatchGrantsArgs): Promise<GrantMatchRow[]> {
      const { data, error } = await client.rpc(RPC_NAME, {
        p_nonprofit_id: args.nonprofitId,
        p_match_count: clampMatchCount(args.matchCount),
        p_include_all_countries: args.includeAllCountries,
        p_include_loose_matches: args.includeLooseMatches,
      });
      if (error) throw new GrantSearchPortError('match');
      const rows = Array.isArray(data) ? data : [];
      return rows.map(normalizeRpcRow);
    },

    async loadPipeline(nonprofitId: string): Promise<GrantPipelineSnapshot> {
      // Mirror the list_open_grants catalog read: same table, same open-status
      // filter. Empty-safe; summarizePipeline handles a zero-row result.
      const { data, error } = await client
        .from('nonprofit_grant_applications')
        .select('amount_requested, deadline')
        .eq('nonprofit_id', nonprofitId)
        .in('status', OPEN_GRANT_STATUSES);
      if (error) throw new GrantSearchPortError('pipeline');
      return summarizePipeline(data);
    },
  };
}
