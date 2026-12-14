/**
 * Enqueue a background research job for one nonprofit (idempotent while active).
 *
 * The enqueue never decides whether the user's request succeeds. It returns a
 * typed result so a failure is visible to the caller instead of vanishing into
 * a console.warn, and `queueNonprofitEnrichmentSafely` is the one-line form a
 * request handler uses: it never throws and logs one structured line on failure.
 */

type InsertError = { code?: string; message?: string } | null;

type SupabaseLike = {
  from: (t: string) => {
    insert: (row: Record<string, unknown>) => {
      select: (cols: string) => {
        single: () => Promise<{
          data: { id: string } | null;
          error: InsertError;
        }>;
      };
    };
  };
};

export type EnqueueEnrichmentError = { code: string | null; message: string };

export type EnqueueEnrichmentResult =
  { ok: true; queued: boolean; jobId?: string } | { ok: false; error: EnqueueEnrichmentError };

/** Postgres unique_violation: an active job already exists for this org
 * (partial unique index nonprofit_enrichment_jobs_one_active). */
const UNIQUE_VIOLATION = '23505';

/** The insert itself, kept apart so the enqueue's error mapping can wrap it. */
async function insertEnrichmentJob(supabase: SupabaseLike, id: string) {
  const { data, error } = await supabase
    .from('nonprofit_enrichment_jobs')
    .insert({
      nonprofit_id: id,
      status: 'queued',
    })
    .select('id')
    .single();
  return { data, error };
}

export async function enqueueNonprofitEnrichmentJob(
  supabase: SupabaseLike,
  nonprofitId: string,
): Promise<EnqueueEnrichmentResult> {
  const id = (nonprofitId || '').trim();
  if (!id) {
    return { ok: false, error: { code: 'invalid_input', message: 'nonprofitId is required' } };
  }

  let outcome: Awaited<ReturnType<typeof insertEnrichmentJob>>;
  try {
    outcome = await insertEnrichmentJob(supabase, id);
  } catch (e) {
    return {
      ok: false,
      error: { code: null, message: e instanceof Error ? e.message : String(e) },
    };
  }

  const { data, error } = outcome;
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { ok: true, queued: false };
    return {
      ok: false,
      error: { code: error.code ?? null, message: error.message ?? 'enqueue failed' },
    };
  }

  return { ok: true, queued: true, jobId: data?.id };
}

/**
 * Enqueue and log, never throw. `site` names the calling branch so a failure
 * line says which door the org came through.
 */
export async function queueNonprofitEnrichmentSafely(
  supabase: unknown,
  nonprofitId: string,
  site: string,
): Promise<EnqueueEnrichmentResult> {
  const result = await enqueueNonprofitEnrichmentJob(supabase as SupabaseLike, nonprofitId);
  if (!result.ok) {
    console.error(
      JSON.stringify({
        event: 'enrichment_enqueue_failed',
        site,
        nonprofit_id: nonprofitId,
        code: result.error.code,
        message: result.error.message,
      }),
    );
  }
  return result;
}
