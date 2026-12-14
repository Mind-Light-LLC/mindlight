import type { ErrorEvent } from '@sentry/react';
import { scrubUrl } from './monitoringScrub';

/**
 * Client side of the edge correlation id.
 *
 * The edge wrapper (supabase/functions/_shared/sentryEdge.ts) tags its Sentry
 * event with the `x-correlation-id` request header when one is present and
 * echoes it back as `correlation_id` on an internal_error body. Until this
 * module existed the web client never sent the header and dropped the echo, so
 * the client event and the edge event for ONE failure could not be joined.
 *
 * What lives here:
 *   - one fresh id per edge call (the header value),
 *   - a ring buffer of the last few failed calls, so an event that fires a
 *     moment AFTER the failing call (a boundary catch, a swallowed rejection)
 *     still carries the ids of the calls that led to it,
 *   - the enrichment step beforeSend runs on every outgoing Sentry event.
 */

export type FailedEdgeCall = {
  functionName: string;
  status: number | undefined;
  correlationId: string;
  at: string;
};

/** Ten is enough to cover a burst of retries without turning `extra` into a log. */
const BUFFER_CAP = 10;

/** Newest first, so index 0 is always the call a reader wants to see. */
let failedCalls: FailedEdgeCall[] = [];

const CORRELATION_HEADER = 'x-correlation-id';

/**
 * Verified 2026-09-18: every edge CORS preflight list allows this header since
 * T427 (fix/edge-cors-correlation-header) reached production on main 2ed203d29
 * and deployed through edge-deploy run 35346209279. The shared list in
 * supabase/functions/_shared/security.ts and the hand-rolled lists in
 * finance-orchestrator, get-pricing, scout and debug-env all carry
 * x-correlation-id, so a browser preflight passes and the edge tags its Sentry
 * event with the same id the client keeps in the buffer. Before 2026-09-18 this
 * read false, because sending an unlisted header fails every edge call at
 * preflight; flip it back to false only if a CORS list ever drops the header.
 */
const EDGE_ALLOWS_CORRELATION_HEADER = true;

export function newCorrelationId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  // Old WebViews and non-secure contexts have no randomUUID. Time plus random
  // is unique enough for a triage key that only needs to match one request.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Header object for an edge call, spread into the request headers. Carries the
 * id now that every edge CORS list allows it (see EDGE_ALLOWS_CORRELATION_HEADER).
 */
export function correlationHeaders(correlationId: string): Record<string, string> {
  if (!EDGE_ALLOWS_CORRELATION_HEADER) return {};
  return { [CORRELATION_HEADER]: correlationId };
}

export function recordFailedCall(entry: FailedEdgeCall): void {
  failedCalls = [entry, ...failedCalls].slice(0, BUFFER_CAP);
}

export function recentFailedCalls(): FailedEdgeCall[] {
  return failedCalls.slice();
}

export function latestCorrelationId(): string | null {
  return failedCalls[0]?.correlationId ?? null;
}

export function resetFailedCallsForTests(): void {
  failedCalls = [];
}

/**
 * The Sentry Vite plugin injects `SENTRY_RELEASE` at build time when
 * SENTRY_AUTH_TOKEN is set. Read it narrowly: the global is untyped and the
 * shape is the plugin's, not ours.
 */
type ReleaseCarrier = { SENTRY_RELEASE?: { id?: unknown } };

export function getMonitoringRelease(): string {
  const carrier = globalThis as ReleaseCarrier;
  const id = carrier.SENTRY_RELEASE?.id;
  return typeof id === 'string' && id.trim() ? id : 'dev';
}

function currentRoute(): string | null {
  if (typeof window === 'undefined' || !window.location) return null;
  // The same scrubber beforeSend applies to request URLs, so a route that
  // carries an invite token or an email in its path is redacted identically.
  return scrubUrl(window.location.pathname);
}

/**
 * Runs AFTER scrubMonitoringEvent so nothing added here bypasses the scrub.
 * Tags are what Sentry's search indexes, so the latest id and the route go
 * there; the buffer is context and goes in `extra`.
 *
 * `correlation_id` means "the most recent failed edge call this session", not
 * "the call that caused this event": an unrelated error an hour later still
 * carries it. A triager checks `at` on recent_failed_calls before following it.
 */
export function enrichMonitoringEvent(event: ErrorEvent): ErrorEvent {
  const tags: NonNullable<ErrorEvent['tags']> = { ...(event.tags ?? {}) };
  const latest = latestCorrelationId();
  if (latest) tags.correlation_id = latest;
  const route = currentRoute();
  if (route) tags.route = route;

  const extra: Record<string, unknown> = { ...(event.extra ?? {}) };
  const recent = recentFailedCalls();
  if (recent.length > 0) extra.recent_failed_calls = recent;

  return { ...event, tags, extra };
}
