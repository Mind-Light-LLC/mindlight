import { api } from '../client';

/**
 * Data module for measured program outcomes (`nonprofit_program_outcomes`).
 *
 * Reads run under the user session and RLS. Reachability proven live 2026-09-02
 * (`npm run rls:truth -- public.nonprofit_program_outcomes`): RLS enabled, five
 * policies, and SELECT is
 * `is_member_of_tenant(nonprofit_id) OR is_platform_admin() OR attestation_id IS NOT NULL`.
 *
 * That last branch is deliberate and worth naming: an ATTESTED outcome is
 * readable by `anon`, because the "Verified by Mind Light" surface shows donors
 * results the org has attested. This module does not use that branch. Every read
 * here is scoped by `nonprofit_id` and lands in the membership branch, so an
 * unattested outcome stays inside the org exactly as before.
 *
 * Table names are written as literals rather than held in a constant: the
 * schema-truth reference scanner derives its demand from string literals, so
 * `.from(CONSTANT)` is invisible to it and the gate would report "nothing to
 * attest" on a file that is entirely database access.
 */

/**
 * One measured outcome. `metric_achieved` null means NOT RECORDED and must never
 * be rendered as zero; the funder report model depends on that distinction.
 */
export interface ProgramOutcome {
  id: string;
  nonprofit_id: string;
  program_id: string | null;
  metric_name: string;
  metric_target: number | null;
  metric_achieved: number | null;
  metric_unit: string | null;
  measurement_period: string | null;
  /** Where the figure came from. NOT NULL on the table, by design. */
  source_attribution: string;
  attestation_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProgramOutcomesResult {
  data: ProgramOutcome[];
  error: { message: string } | null;
}

type ErrorShape = { message: string } | null;

/**
 * Row bound. An unbounded PostgREST select asks for the whole table, and the
 * `@api` contract does not throw, so a caller that skips error destructuring
 * renders an empty list instead of failing.
 */
const LIST_MAX = 500;

interface OutcomeSelect {
  eq(column: string, value: string): OutcomeSelect;
  in(column: string, values: readonly string[]): OutcomeSelect;
  order(column: string, options: { ascending: boolean }): OutcomeSelect;
  limit(count: number): OutcomeSelect & PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface OutcomeTable {
  select(columns: string): OutcomeSelect;
}
interface OutcomeClient {
  from(table: string): OutcomeTable;
}

const OUTCOME_COLUMNS =
  'id, nonprofit_id, program_id, metric_name, metric_target, metric_achieved, metric_unit, ' +
  'measurement_period, source_attribution, attestation_id, notes, created_at, updated_at';

function client(): OutcomeClient {
  return api.supabase as unknown as OutcomeClient;
}

function asRows(data: unknown): ProgramOutcome[] {
  return Array.isArray(data) ? (data as ProgramOutcome[]) : [];
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

/** Every outcome for one org, newest first. Empty when signed out. */
export async function listOutcomesForNonprofit(
  nonprofitId: string,
): Promise<ProgramOutcomesResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const res = await client()
    .from('nonprofit_program_outcomes')
    .select(OUTCOME_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .order('created_at', { ascending: false })
    .limit(LIST_MAX);
  return { data: asRows(res.data), error: res.error };
}

/**
 * Outcomes for a set of programs, which is what a funder report needs: the
 * programs a grant is allocated to, and nothing else.
 *
 * An empty `programIds` returns an empty list WITHOUT querying, because a
 * `.in()` on an empty set is a query whose answer is already known, and running
 * it would read the whole org.
 */
export async function listOutcomesForPrograms(
  nonprofitId: string,
  programIds: readonly string[],
): Promise<ProgramOutcomesResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const ids = programIds.filter((id) => typeof id === 'string' && id.length > 0);
  if (ids.length === 0) return { data: [], error: null };
  const res = await client()
    .from('nonprofit_program_outcomes')
    .select(OUTCOME_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .in('program_id', ids)
    .order('created_at', { ascending: false })
    .limit(LIST_MAX);
  return { data: asRows(res.data), error: res.error };
}

export const programOutcomesApi = {
  listForNonprofit: listOutcomesForNonprofit,
  listForPrograms: listOutcomesForPrograms,
};
