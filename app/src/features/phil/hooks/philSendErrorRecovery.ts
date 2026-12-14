/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PHIL SEND ERROR RECOVERY
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Maps any failure that surfaces from a Phil send - network, edge function,
 * Supabase RPC, database, LLM upstream - to one of a small set of narrative
 * messages for the user. The raw error is ALWAYS forwarded to Sentry via
 * `reportPhilOperationalIssue` so engineers can diagnose; only the narrative
 * text reaches the chat surface.
 *
 * Rule: **raw database text and JavaScript stack frames must never reach the
 * user, even in development.** Our DEV mode previously did this, which leaked
 * things like `relation "public.nonprofit_agent_usage_events" does not exist`
 * into the UI and looked unprofessional. Sentry is where debug strings live.
 *
 * To see the raw error while developing, check the browser console (the error
 * is also `console.error`'d where it's caught) or your Sentry dashboard.
 */

// ─── Error extraction ──────────────────────────────────────────────────────

export const extractPhilErrorMessage = (error: unknown): string => {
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
};

export const extractPhilErrorCode = (error: unknown): string | null => {
  if (!error || typeof error !== 'object') return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && code.trim() ? code.trim().toUpperCase() : null;
};

// ─── Error bucket classification ───────────────────────────────────────────

export type PhilErrorBucket =
  | 'attachment'
  | 'rate_limit'
  | 'api_key'
  | 'cors'
  | 'network'
  | 'workspace_access'
  | 'auth'
  | 'db_policy'
  | 'runtime_load'
  | 'schema_drift'
  | 'llm_provider'
  | 'background_job'
  | 'generic';

const ERROR_CODE_BUCKETS: Readonly<Record<string, PhilErrorBucket>> = {
  RATE_LIMIT_EXCEEDED: 'rate_limit',
  UNAUTHORIZED: 'auth',
  FORBIDDEN: 'workspace_access',
  CONFIG_ERROR: 'api_key',
  PROVIDER_ERROR: 'llm_provider',
  LLM_PROVIDER_ERROR: 'llm_provider',
};

export function classifyPhilError(
  errorMessage: string,
  errorCode: string | null = null,
): PhilErrorBucket {
  const codeBucket = errorCode ? ERROR_CODE_BUCKETS[errorCode.toUpperCase()] : null;
  if (codeBucket) return codeBucket;
  const lower = errorMessage.toLowerCase();

  if (
    lower.includes('phil attachment failed') ||
    lower.includes('attachment could not be securely loaded')
  ) {
    return 'attachment';
  }

  if (
    errorMessage.includes('Rate limit') ||
    errorMessage.includes('daily limit') ||
    errorMessage.includes('agent_credit')
  ) {
    return 'rate_limit';
  }

  if (
    errorMessage.includes('PHIL_OPENAI_API_KEY') ||
    errorMessage.includes('PHIL_SOVEREIGN_API_KEY') ||
    errorMessage.includes('Sovereign AI key') ||
    errorMessage.includes('not configured') ||
    errorMessage.includes('PHIL_LLM_PROVIDER')
  ) {
    return 'api_key';
  }

  // CORS often surfaces only as Failed to fetch; also match explicit CORS strings.
  if (
    lower.includes('access-control-allow-origin') ||
    lower.includes('blocked by cors') ||
    lower.includes('cors policy') ||
    (lower.includes('cors') && lower.includes('origin'))
  ) {
    return 'cors';
  }

  if (
    errorMessage.includes('Failed to fetch') ||
    errorMessage.includes('NetworkError') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('network request failed')
  ) {
    // Local dev + remote Supabase: Failed to fetch is usually CORS or Edge down, not Wi-Fi.
    if (
      typeof window !== 'undefined' &&
      (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1')
    ) {
      return 'cors';
    }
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
    lower.includes('sovereign ai') ||
    lower.includes('vllm http') ||
    lower.includes('llm request failed') ||
    lower.includes('failed to produce a response')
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
  // when migrations and deployed code drift. Users should never see the raw
  // message - give them a clear "server out of sync" narrative instead.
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

// ─── Narrative copy for each bucket ────────────────────────────────────────
//
// These strings are the ONLY text that reaches the chat UI on failure. They
// are never parameterized with the raw error; that would re-introduce the DB
// leak we are fixing.

const BUCKET_COPY: Record<PhilErrorBucket, string> = {
  attachment:
    'Phil could not securely read that attachment. Attach the file again and retry your message.',
  rate_limit:
    "You've reached your daily AI usage limit. Upgrade to Pro in the Billing portal for more capacity, or try again tomorrow.",
  api_key: "There's a configuration issue on the server side. Please contact support.",
  cors: 'Could not reach Mind Light services from this browser origin (often local HTTPS + Edge CORS). If you are on localhost, redeploy Edge functions after the CORS allowlist update. This is usually not your Wi-Fi.',
  network:
    'Could not complete the request to Mind Light services. Try again in a moment. If it keeps happening, refresh the page or check whether Edge functions are up.',
  workspace_access:
    "Your account doesn't have access to this organization's Phil workspace, or your role can't run this action. Ask an admin to confirm your team membership.",
  auth: 'Your sign-in session may have expired. Sign out and back in, then try again.',
  db_policy:
    "Phil couldn't read or write workspace data for this action (database permissions). Ask an org admin to verify your team access, or contact support if this persists.",
  runtime_load:
    "Phil couldn't load your workspace context (this is usually temporary). Refresh the page or try again in a moment.",
  schema_drift:
    "Phil's server is briefly out of sync with the latest update. Try again in a minute; if it keeps happening, refresh the page.",
  llm_provider:
    'The AI service had trouble finishing that request. Please try again in a moment. If it keeps happening, try a shorter message.',
  background_job:
    "Phil's background run didn't complete. Try again in a few seconds, or refresh the page if the problem persists.",
  generic:
    'I ran into a hiccup processing that. Try again; if this keeps happening, refresh the page.',
};

/**
 * Shown after the first-run interview's access retries are exhausted. A brand
 * new workspace often rejects the first turn because the team row is still
 * landing. That is not the same as a person who truly has no seat.
 */
export const FIRST_RUN_WORKSPACE_OPENING_MESSAGE =
  'Your workspace is still opening, so Phil could not start that conversation yet. Wait a few seconds and try again. If this keeps happening, ask an admin to confirm you are on the team.';

export function mapPhilSendErrorToUserMessage(
  errorMessage: string,
  errorCode: string | null = null,
): string {
  const bucket = classifyPhilError(errorMessage, errorCode);
  return BUCKET_COPY[bucket];
}

/**
 * True when a failed turn was rejected at the workspace-access gate BEFORE the
 * model ran: 403 membership denial, 401 auth, or the 503 "could not verify"
 * infra fault. These are the only failures the auto-fired first-run onboarding
 * interview retries once, because right after signup they are usually the
 * provisioning tail still settling (2026-08-24: the interview fired into a
 * workspace whose team row landed seconds later, and a brand-new owner's first
 * Phil words were an access denial). Pre-model rejections are side-effect free,
 * so one retry can never double-run a turn.
 */
export function isRetryableFirstRunAccessFailure(
  errorMessage: string,
  errorCode: string | null = null,
): boolean {
  const bucket = classifyPhilError(errorMessage, errorCode);
  if (bucket === 'workspace_access' || bucket === 'auth') return true;
  // The domain router's 503 MEMBERSHIP_CHECK_UNAVAILABLE (classifies 'generic',
  // matched here by its stable message so plain generic failures never retry).
  return errorMessage.includes('Could not verify workspace access');
}
