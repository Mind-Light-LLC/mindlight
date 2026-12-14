/**
 * Server-side mirror of the client error classifier.
 *
 * Mirrors src/features/phil/hooks/philSendErrorRecovery.ts so the same error
 * string classifies into the same bucket on both sides of the wire. The two
 * files share a contract by convention today; the golden table test at
 * supabase/functions/tests/phil-llm-error-buckets.test.ts enforces parity.
 *
 * Bucket names match the constraint in phil_llm_calls.error_bucket_check.
 *
 * If you change the rules here, mirror the change in the client classifier
 * AND update the golden table test in the same PR.
 */

export type PhilErrorBucket =
  | 'rate_limit'
  | 'api_key'
  | 'network'
  | 'workspace_access'
  | 'auth'
  | 'db_policy'
  | 'runtime_load'
  | 'schema_drift'
  | 'llm_provider'
  | 'background_job'
  | 'generic';

/**
 * Classify a raw error string into one of the known buckets.
 *
 * The substring rules below are copied verbatim from the client classifier.
 * Order matters: earlier rules win on overlapping matches. This intentional
 * ordering keeps narrow categories (rate_limit, api_key) ahead of catch-alls
 * (db_policy, schema_drift, generic).
 */
export function classifyPhilError(errorMessage: string): PhilErrorBucket {
  const lower = errorMessage.toLowerCase();

  if (
    errorMessage.includes('Rate limit') ||
    errorMessage.includes('daily limit') ||
    errorMessage.includes('agent_credit')
  ) {
    return 'rate_limit';
  }

  if (
    errorMessage.includes('PHIL_OPENAI_API_KEY') ||
    errorMessage.includes('AWS_ACCESS_KEY_ID') ||
    errorMessage.includes('not configured') ||
    errorMessage.includes('PHIL_LLM_PROVIDER')
  ) {
    return 'api_key';
  }

  if (errorMessage.includes('Failed to fetch') || errorMessage.includes('NetworkError')) {
    return 'network';
  }

  if (
    errorMessage.includes('You do not have access to this nonprofit') ||
    errorMessage.includes('Your role does not allow this Phil operator')
  ) {
    return 'workspace_access';
  }

  if (
    errorMessage === 'Unauthorized' ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    (lower.includes('session') && lower.includes('expired'))
  ) {
    return 'auth';
  }

  if (
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('violates row-level security')
  ) {
    return 'db_policy';
  }

  if (errorMessage.includes('Unable to load Phil runtime')) {
    return 'runtime_load';
  }

  if (
    lower.includes('gemini http') ||
    lower.includes('llm request failed') ||
    lower.includes('failed to produce a response') ||
    lower.includes('anthropic http')
  ) {
    return 'llm_provider';
  }

  if (
    lower.includes('phil v2 background job') ||
    lower.includes('job completed without a v2 result') ||
    lower.includes('chat_queue did not return') ||
    (lower.includes('phil') && lower.includes('async') && lower.includes('job'))
  ) {
    return 'background_job';
  }

  // Postgres "relation does not exist" / "column ... does not exist" shows up
  // when migrations and deployed code drift.
  if (
    lower.includes('relation ') ||
    lower.includes('column ') ||
    lower.includes('does not exist') ||
    lower.includes('schema cache') ||
    (lower.includes('42p') && lower.includes('postgres'))
  ) {
    return 'schema_drift';
  }

  return 'generic';
}

/**
 * Extract a single error string from any thrown value. Mirrors
 * extractPhilErrorMessage in the client classifier.
 */
export function extractPhilErrorMessage(error: unknown): string {
  if (!error) return 'Unknown error';
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === 'object') {
    const rec = error as Record<string, unknown>;
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message;
    if (typeof rec.error === 'string' && rec.error.trim()) return rec.error;
    if (typeof rec.details === 'string' && rec.details.trim()) return rec.details;
    if (typeof rec.hint === 'string' && rec.hint.trim()) return rec.hint;
  }
  return 'Unknown error';
}
