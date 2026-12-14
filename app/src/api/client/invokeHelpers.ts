import { supabase } from '@lib/supabaseClient';
import { getEdgeInvokeDetails, setEdgeInvokeDetails } from '@lib/edgeInvokeDetails';
import { recordFailedCall } from '@lib/monitoringFailedCalls';

/**
 * Attach edge details to the friendly error and record the failure in the
 * correlation buffer. Only a real HTTP Response counts: a transport failure
 * (DNS, offline, a throw before fetch) never reached the edge, so there is no
 * edge event to join and recording it would hand a triager a dead id.
 * `correlationId` is the id the CLIENT generated: by the time this runs the
 * Response body has usually been consumed by extractEdgeFunctionErrorMessage,
 * so the echoed id cannot be re-read.
 */
export function patchInvokeErrorMetadata(
  friendly: Error,
  raw: unknown,
  functionName: string,
  correlationId?: string,
) {
  const ctx = (raw as { context?: unknown })?.context;
  if (!(ctx instanceof Response)) return;
  const existing = getEdgeInvokeDetails(friendly);
  const status = ctx.status;
  setEdgeInvokeDetails(friendly, {
    ...existing,
    functionName,
    status,
    path: `/functions/v1/${functionName}`,
    correlationId: existing?.correlationId ?? correlationId,
  });
  // The direct-fetch path records with the echoed id before this runs; do
  // not double-count that failure.
  if (existing?.correlationId) return;
  if (correlationId) {
    recordFailedCall({ functionName, status, correlationId, at: new Date().toISOString() });
  }
}

export const isInvokeTransportError = (error: unknown) => {
  const errObj = error as { name?: string; message?: string } | null | undefined;
  const message = errObj?.message || '';
  return (
    errObj?.name === 'FunctionsFetchError' ||
    message.includes('Failed to send a request to the Edge Function') ||
    message.includes('Failed to fetch') ||
    message.includes('NetworkError')
  );
};

interface ResponseLike {
  clone?: () => ResponseLike;
  json?: () => Promise<unknown>;
  text?: () => Promise<string>;
}

export const extractEdgeFunctionErrorMessage = async (error: unknown): Promise<string | null> => {
  const ctx = (error as { context?: ResponseLike } | null | undefined)?.context;
  if (!ctx) return null;

  let body: Record<string, unknown> | null = null;
  if (typeof ctx.json === 'function') {
    try {
      const jsonSource = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
      const parsed = await jsonSource.json?.();
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      body = null;
    }
  }
  if (!body && typeof ctx.text === 'function') {
    try {
      const textSource = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
      const text = await textSource.text?.();
      if (text) {
        try {
          const parsed = JSON.parse(text) as unknown;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            body = parsed as Record<string, unknown>;
          } else {
            return text;
          }
        } catch {
          return text;
        }
      }
    } catch {
      return null;
    }
  }
  if (!body || typeof body !== 'object') return null;

  return (
    (typeof body.error === 'string' && body.error) ||
    (typeof body.message === 'string' && body.message) ||
    (typeof body.error_description === 'string' && body.error_description) ||
    null
  );
};

// Hide raw Postgres / RLS / stack-trace strings behind a stable fallback
// so they never reach a user-visible surface (chat, toasts, banners).
// Raw text is still logged in `_handleError` → console + audit.
//
// Patterns we consider "unsafe to surface":
//   - Postgres DDL/DML: `relation "x" does not exist`, `column "x" does not exist`
//   - RLS: `row-level security`, `permission denied`, `violates`
//   - Postgres SQLSTATE codes: `42P01`, `42883`, etc.
//   - PostgREST codes and schema-cache text: `PGRST204`,
//     `Could not find the 'x' column of 'y' in the schema cache`
//   - Postgres cast errors, which quote the raw input: `invalid input syntax for ...`
//   - Generic transport errors we already handled elsewhere: `non-2xx`, `Failed to fetch`
//   - Stack frames: a file path + line number (e.g. `at foo.ts:42`)
//   - Empty / whitespace
const RAW_LEAK_PATTERNS = [
  /relation\s+"[^"]+"\s+does not exist/i,
  /column\s+"?[^"\s]+"?\s+does not exist/i,
  /row-level security/i,
  /permission denied/i,
  /violates\s+\w+\s+constraint/i,
  /\b4[023][a-z0-9]{3}\b/i, // Postgres SQLSTATE (42P01, 42883, 23505, etc.)
  /\bPGRST\d{3}\b/i, // PostgREST codes (PGRST204 etc.), which SQLSTATE's shape misses
  /in the schema cache/i, // PostgREST schema-cache misses name real columns and tables
  /invalid input syntax for/i,
  /non[- ]?2xx/i,
  /^\s*at\s+.+:\d+/m, // stack frames
];

export const looksLikeRawLeak = (s: string): boolean => {
  if (!s.trim()) return true;
  return RAW_LEAK_PATTERNS.some((re) => re.test(s));
};

export const getSessionToken = async (): Promise<string | null> => {
  try {
    const maxAttempts = 12;
    const delayMs = 50;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const {
        data: { session },
      } = await (supabase as any).auth.getSession();
      if (session?.access_token) return session.access_token;
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
    return null;
  } catch {
    return null;
  }
};
