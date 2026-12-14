/**
 * Public Sentry wrapper for Edge function handlers.
 *
 * This module reuses `_shared/edgeErrorReporter.ts` (fetch-based Sentry
 * envelope POST without SDK overhead) and adds deterministic secret and PII
 * scrubbing via `piiScrub.ts` before any error message, stack, cause, request
 * URL query string, header map, or context reaches console logs or Sentry.
 *
 * No `any`, no em dashes.
 */

import {
  captureEdgeError as rawCaptureEdgeError,
  type EdgeErrorContext,
} from './edgeErrorReporter.ts';
import {
  scrubMetadataRecord,
  scrubTextForExternalTelemetry,
  scrubUrlForExternalTelemetry,
} from '../phil-grader-worker/lib/piiScrub.ts';

export type { EdgeErrorContext };
export type EdgeHandler = (req: Request) => Promise<Response> | Response;

function formatScrubbedCause(cause: unknown): string {
  if (cause instanceof Error) {
    const name = scrubTextForExternalTelemetry(cause.name || 'Error').text;
    const msg = scrubTextForExternalTelemetry(cause.message).text;
    return `${name}: ${msg}`;
  }
  if (typeof cause === 'string') {
    return scrubTextForExternalTelemetry(cause).text;
  }
  try {
    return JSON.stringify(scrubMetadataRecord(cause));
  } catch {
    return scrubTextForExternalTelemetry(String(cause)).text;
  }
}

function sanitizeErrorForSentry(error: unknown): unknown {
  if (error instanceof Error) {
    const cleanName = scrubTextForExternalTelemetry(error.name || 'Error').text;
    const cleanMessage = scrubTextForExternalTelemetry(error.message).text;
    const sanitized = new Error(cleanMessage);
    sanitized.name = cleanName;

    let cleanStack =
      typeof error.stack === 'string'
        ? scrubTextForExternalTelemetry(error.stack).text
        : `${cleanName}: ${cleanMessage}`;

    if (error.cause !== undefined) {
      const causeSummary = formatScrubbedCause(error.cause);
      cleanStack = `${cleanStack}\nCaused by: ${causeSummary}`;
    }
    sanitized.stack = cleanStack;
    return sanitized;
  }

  if (typeof error === 'string') {
    return scrubTextForExternalTelemetry(error).text;
  }

  return scrubMetadataRecord(error);
}

function sanitizeContextForSentry(context: EdgeErrorContext): EdgeErrorContext {
  const scrubbed = scrubMetadataRecord(context);
  const base =
    scrubbed && typeof scrubbed === 'object' && !Array.isArray(scrubbed)
      ? (scrubbed as Record<string, unknown>)
      : {};
  const safe: EdgeErrorContext = {
    ...base,
    fn: scrubTextForExternalTelemetry(context.fn).text,
  };
  if (typeof context.url === 'string') {
    safe.url = scrubUrlForExternalTelemetry(context.url);
  }
  if (typeof context.request_url === 'string') {
    safe.request_url = scrubUrlForExternalTelemetry(context.request_url);
  }
  return safe;
}

/** Scrubbed wrapper around edgeErrorReporter.captureEdgeError. */
export async function captureEdgeError(error: unknown, context: EdgeErrorContext): Promise<void> {
  await rawCaptureEdgeError(sanitizeErrorForSentry(error), sanitizeContextForSentry(context));
}

function isSafeCorrelationCandidate(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return scrubTextForExternalTelemetry(trimmed).redactionCount === 0;
}

/**
 * Extract a correlation id from a request, generating a fresh uuid when none
 * is present or when a caller-supplied value contains PII or credentials.
 */
async function resolveCorrelationId(req: Request): Promise<string> {
  const headerValue = req.headers.get('x-correlation-id');
  if (headerValue && isSafeCorrelationCandidate(headerValue)) {
    return headerValue.trim();
  }

  const contentType = req.headers.get('content-type') || '';
  if (contentType.includes('application/json') && req.body && !req.bodyUsed) {
    try {
      const clone = req.clone();
      const json: unknown = await clone.json();
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        const fromBody = (json as Record<string, unknown>).correlation_id;
        if (typeof fromBody === 'string' && isSafeCorrelationCandidate(fromBody)) {
          return fromBody.trim();
        }
      }
    } catch {
      // Body parse failure is non-fatal; fall through to uuid.
    }
  }

  return crypto.randomUUID();
}

/**
 * Wrap an Edge handler with scrubbed Sentry exception capture.
 *
 * On thrown error: awaits captureEdgeError with scrubbed error, stack/cause,
 * and scrubbed request URL, then returns a sanitized JSON 500 with
 * `{ ok: false, error: 'internal_error', correlation_id }`.
 */
export function withSentryEdge(fnName: string, handler: EdgeHandler): EdgeHandler {
  return async (req: Request): Promise<Response> => {
    const correlationId = await resolveCorrelationId(req);
    try {
      return await handler(req);
    } catch (err) {
      const context: EdgeErrorContext = {
        fn: fnName,
        correlation_id: correlationId,
        request_url: scrubUrlForExternalTelemetry(req.url),
        http_method: req.method,
      };
      try {
        await captureEdgeError(err, context);
      } catch {
        // Capture failures must never break the request path.
      }
      const body = JSON.stringify({
        ok: false,
        error: 'internal_error',
        correlation_id: correlationId,
      });
      return new Response(body, {
        status: 500,
        headers: { 'content-type': 'application/json' },
      });
    }
  };
}
