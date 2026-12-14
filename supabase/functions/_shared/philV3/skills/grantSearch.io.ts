/**
 * Phil grant_search skill typed input / output (Edge / Deno runtime).
 *
 * Pure type module per the distillation `<skill>.io.ts` pattern: no runtime, no
 * I/O, no `any`. The `Skill` interface stays generic (`run` returns a
 * `SkillDraft`); these are the grant_search-specific shapes the skill body and
 * its tests reason about before the draft is assembled.
 *
 * `grant_search` is a `read_only` retrieval skill: given a nonprofit and optional
 * filters it returns a ranked list of `GrantSearchFit`, each carrying a
 * deterministic, structured fit rationale (no LLM prose) and any
 * `hidden_requirements`-derived `GrantBlocker[]`. There is NO write shape here.
 *
 * No cross-runtime import. No `any`.
 */

/** Optional caller filters. All permissive; each defaults to the RPC / skill default. */
export interface GrantSearchFilters {
  /** Max rows to request from the RPC (maps to p_match_count; default 25, hard cap 200). */
  matchCount?: number;
  /** Bypass the country gate (maps to p_include_all_countries; default false). */
  includeAllCountries?: boolean;
  /** Bypass entity-type + subdivision gates (maps to p_include_loose_matches; default false). */
  includeLooseMatches?: boolean;
  /**
   * Client-side minimum similarity to keep a row as a fit (default 0.20). The RPC
   * already applies its own jurisdiction gates server-side; this is the fit floor.
   */
  minFitScore?: number;
}

/** The skill input. The skill passes only `nonprofitId` to the RPC; it derives no embedding. */
export interface GrantSearchInput {
  nonprofitId: string;
  filters?: GrantSearchFilters;
}

/** A single deal-breaker lifted from `grant_opportunities.hidden_requirements`. */
export interface GrantBlocker {
  /** Short label lifted from a hidden_requirements entry. */
  label: string;
  /** The hidden_requirements detail text, truncated to a bounded length. */
  detail: string;
}

/** How many blocker labels a rendered string names before it summarizes the rest. */
export const MAX_NAMED_BLOCKERS = 2;

/**
 * Render blockers as NAMED requirements rather than a count.
 *
 * Lives here, beside the type, because both `grant_search` renderers need the
 * identical string and a drifting second copy is how the prose and the card end
 * up disagreeing about the same grant. The prose path wraps it in a "Next:"
 * step; the card path uses it as the Eligibility value.
 *
 * WHY: the online grader scored `grant_search` **0.01 on actionability across 18
 * production turns** (against 0.86 for `grant_live_scan`), repeatedly noting that
 * the answer "does not name concrete actions or finite outcomes". Both renderers
 * were printing "2 requirement(s) to review", which tells the reader a number and
 * leaves them nothing to check. A named requirement is a finite outcome.
 *
 * Returns null when there is nothing to name, so callers keep their own
 * no-blockers wording rather than being handed an empty string to test.
 */
export function namedBlockerLabels(blockers: readonly GrantBlocker[]): string | null {
  if (blockers.length === 0) return null;
  const named = blockers.slice(0, MAX_NAMED_BLOCKERS).map((b) => b.label);
  const rest = blockers.length - named.length;
  return `${named.join(' and ')}${rest > 0 ? `, plus ${rest} more` : ''}`;
}

/** One ranked grant match the skill surfaces. */
export interface GrantSearchFit {
  opportunityId: string;
  title: string;
  funderName: string;
  /** RPC similarity (0..1), surfaced as the fit score. */
  fitScore: number;
  /** Deterministic, structured rationale naming the Ledger driver and the grant. No LLM prose. */
  fitRationale: string;
  blockers: GrantBlocker[];
}

/** The skill result, pre-draft. `abstained` drives the loop's `abstained` envelope. */
export interface GrantSearchResult {
  fits: GrantSearchFit[];
  /** True when no row cleared the fit floor or there was no citable Ledger driver. */
  abstained: boolean;
}
