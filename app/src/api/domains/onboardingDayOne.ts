import { api } from '../client';
import { grantsApi } from './grants/grantsApi';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ONBOARDING DAY ONE: the grants a new workspace keeps
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Step four of day one shows up to three matched opportunities and keeps the
 * ones the person says fit. Reads go through the jurisdiction-aware matcher
 * (`match_grant_opportunities_for_nonprofit`); writes land as `researching`
 * rows on `nonprofit_grants`, the table the Grants board already reads, in the
 * same shape `saveDiscoveredGrantOpportunity` writes.
 *
 * Honesty rules: `amount_requested` is never set (the funder's range is not
 * this organization's ask); `deadline` only from a real timestamp; the reason
 * a grant was shown is stored beside it as provenance. Insert RLS requires
 * `feature:grant_orchestrator` or a responsible role, so a member without it
 * gets the error back, never a silent write. Never throws. No `any`.
 */

const DAY_ONE_KEEP_KEY = 'day_one_keep_v1';

/** The matcher columns day one reads; a structural subset of the RPC's TABLE result. */
export interface DayOneGrantMatch {
  id: string;
  title: string;
  funderName: string;
  summary: string | null;
  amountMin: number | null;
  amountMax: number | null;
  deadline: string | null;
  focusAreas: string[];
  geographicFocus: string[];
  startupFriendly: boolean | null;
  similarity: number | null;
  countryMatch: boolean | null;
  applicationUrl: string | null;
}

interface MatcherRow {
  id?: unknown;
  title?: unknown;
  funder_name?: unknown;
  summary?: unknown;
  ai_grant_summary?: unknown;
  amount_min?: unknown;
  amount_max?: unknown;
  deadline?: unknown;
  focus_areas?: unknown;
  geographic_focus?: unknown;
  startup_friendly?: unknown;
  similarity?: unknown;
  country_match?: unknown;
  application_url?: unknown;
}

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null;
const num = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
};
const toError = (value: unknown): Error => {
  if (value instanceof Error) return value;
  const message = (value as { message?: unknown } | null)?.message;
  return new Error(typeof message === 'string' ? message : 'The grant matcher failed.');
};
const bool = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v !== '') : [];

/** Pure: one matcher row as the day-one shape, or null when it names no grant. */
export function toDayOneGrantMatch(row: MatcherRow): DayOneGrantMatch | null {
  const id = str(row.id);
  const title = str(row.title);
  const funderName = str(row.funder_name);
  if (!id || !title || !funderName) return null;
  return {
    id,
    title,
    funderName,
    summary: str(row.ai_grant_summary) ?? str(row.summary),
    amountMin: num(row.amount_min),
    amountMax: num(row.amount_max),
    deadline: str(row.deadline),
    focusAreas: strings(row.focus_areas),
    geographicFocus: strings(row.geographic_focus),
    startupFriendly: bool(row.startup_friendly),
    similarity: num(row.similarity),
    countryMatch: bool(row.country_match),
    applicationUrl: str(row.application_url),
  };
}

export interface KeptGrant {
  match: DayOneGrantMatch;
  /** The reason shown on the card, kept beside the row as provenance. */
  why: string;
}

export interface KeptGrantRow {
  nonprofit_id: string;
  funder_name: string;
  grant_name: string;
  title: string;
  status: 'researching';
  deadline: string | null;
  focus_area: string | null;
  notes: string;
  extracted_data: Record<string, unknown>;
}

/** Pure: the row one kept grant becomes. */
export function buildKeptGrantRow(
  nonprofitId: string,
  kept: KeptGrant,
  keptAt: string,
): KeptGrantRow {
  const { match } = kept;
  return {
    nonprofit_id: nonprofitId,
    funder_name: match.funderName,
    grant_name: match.title,
    title: match.title,
    status: 'researching',
    deadline: match.deadline,
    focus_area: match.focusAreas[0] ?? null,
    notes: `Kept on day one. ${kept.why}`,
    extracted_data: {
      [DAY_ONE_KEEP_KEY]: {
        kept_at: keptAt,
        opportunity_id: match.id,
        why: kept.why,
        amount_min: match.amountMin,
        amount_max: match.amountMax,
        similarity: match.similarity,
        application_url: match.applicationUrl,
      },
    },
  };
}

interface InsertClient {
  from(table: 'nonprofit_grants'): {
    insert(rows: KeptGrantRow[]): {
      select(columns: 'id'): PromiseLike<{
        data: Array<{ id: string }> | null;
        error: { message: string } | null;
      }>;
    };
  };
}

export const onboardingDayOneApi = {
  /** Up to three matched opportunities for a new workspace, best fit first. */
  matchGrantsForDayOne: async (
    nonprofitId: string,
  ): Promise<{ data: DayOneGrantMatch[]; error: Error | null }> => {
    const { data, error } = await grantsApi.discoverForNonprofit(nonprofitId, { matchCount: 3 });
    if (error) return { data: [], error: toError(error) };
    const rows = Array.isArray(data) ? (data as MatcherRow[]) : [];
    return {
      data: rows.map(toDayOneGrantMatch).filter((m): m is DayOneGrantMatch => m !== null),
      error: null,
    };
  },

  /** Insert the kept grants as researching rows. Returns how many landed. */
  keepGrants: async (
    params: { nonprofitId: string; grants: KeptGrant[] },
    deps: { client?: InsertClient; now?: () => Date } = {},
  ): Promise<{ kept: number; error: Error | null }> => {
    if (params.grants.length === 0) return { kept: 0, error: null };
    const client = deps.client ?? (api.supabase as unknown as InsertClient);
    const keptAt = (deps.now?.() ?? new Date()).toISOString();
    const rows = params.grants.map((grant) => buildKeptGrantRow(params.nonprofitId, grant, keptAt));
    try {
      const result = await client.from('nonprofit_grants').insert(rows).select('id');
      if (result.error) return { kept: 0, error: new Error(result.error.message) };
      return { kept: result.data?.length ?? 0, error: null };
    } catch (error) {
      return { kept: 0, error: error instanceof Error ? error : new Error('The save failed.') };
    }
  },
};
