/**
 * Edge function error reporter.
 *
 * The Supabase Edge functions had no server-side error aggregation: genuine
 * faults vanished into per-invocation `console.*` output that nobody watches.
 * This is the single capture point. It:
 *
 *   1. ALWAYS emits one structured `[edge-error]` JSON line. This is the
 *      reliable, synchronous mechanism, filterable in the Supabase dashboard
 *      and routable to any log drain / alert.
 *   2. If a DSN is present (read from `SENTRY_DSN` first, then
 *      `EDGE_SENTRY_DSN`, both set as Supabase function secrets), also
 *      best-effort POSTs the event to Sentry's envelope endpoint via `fetch`.
 *      No SDK dependency, so Edge cold-starts stay lean. It never throws and
 *      only adds latency on the error path (5xx), which is rare.
 *
 * PII SAFETY: only the error type/message/stack and a small caller-supplied
 * `context` are forwarded. Headers, cookies, query strings and bodies are
 * never captured. Since T414 (2026-09-17) the error shape and the context are
 * scrubbed ONCE, before either sink sees them: emails, JWTs, bearer tokens,
 * credential assignments and Luhn-valid card-length digit runs become
 * `[redacted]`, and context keys that name a sensitive field are dropped
 * (see `edgeErrorScrub.ts` for the 2026-09-16 probe that forced this). That is
 * the second line of defence; still never pass donor PII, card data, tokens,
 * or auth headers in `context`.
 */

import { scrubEdgeContext, scrubEdgeText, scrubErrorShape } from './edgeErrorScrub.ts';

export interface EdgeErrorContext {
  /** The function/router name, e.g. "stripe-api". */
  fn: string;
  /** Optional normalized error code. */
  code?: string;
  /** Optional HTTP status the caller is returning. */
  httpStatus?: number;
  [key: string]: unknown;
}

interface ParsedDsn {
  envelopeUrl: string;
  publicKey: string;
}

/**
 * `correlation_id` is caller-controlled: `sentryEdge.ts` reads it from the
 * `x-correlation-id` request header. Cap it so a hostile header cannot pad
 * the log line or carry arbitrary text into the envelope.
 */
const CORRELATION_ID_MAX = 128;
const CORRELATION_ID_STRIP_RE = /[^A-Za-z0-9._-]/g;

/** Parse a Sentry DSN (`https://<key>@<host>/<project_id>`) into ingest parts. */
function parseSentryDsn(dsn: string): ParsedDsn | null {
  try {
    const u = new URL(dsn);
    const projectId = u.pathname.replace(/^\/+/, '');
    if (!projectId || !u.username) return null;
    return {
      envelopeUrl: `${u.protocol}//${u.host}/api/${projectId}/envelope/`,
      publicKey: u.username,
    };
  } catch {
    return null;
  }
}

function toErrorShape(error: unknown): { type: string; value: string; stack?: string } {
  if (error instanceof Error) {
    return { type: error.name || 'Error', value: error.message, stack: error.stack };
  }
  if (typeof error === 'string') return { type: 'Error', value: error };
  try {
    return { type: 'NonError', value: JSON.stringify(error) };
  } catch {
    return { type: 'NonError', value: String(error) };
  }
}

/** Scrub the context once and rebuild the typed shape the sinks rely on. */
function toSafeContext(context: EdgeErrorContext): EdgeErrorContext {
  const scrubbed = scrubEdgeContext(context);
  const safe: EdgeErrorContext = { ...scrubbed, fn: scrubEdgeText(context.fn) };
  if (typeof context.code === 'string') safe.code = scrubEdgeText(context.code);
  else delete safe.code;
  if (typeof context.httpStatus === 'number') safe.httpStatus = context.httpStatus;
  else delete safe.httpStatus;
  const correlation = scrubbed.correlation_id;
  if (typeof correlation === 'string') {
    safe.correlation_id = correlation
      .replace(CORRELATION_ID_STRIP_RE, '')
      .slice(0, CORRELATION_ID_MAX);
  }
  return safe;
}

async function sendToSentry(
  eventId: string,
  err: ReturnType<typeof toErrorShape>,
  context: EdgeErrorContext,
): Promise<void> {
  const dsn = Deno.env.get('SENTRY_DSN') || Deno.env.get('EDGE_SENTRY_DSN');
  if (!dsn) return;
  const parsed = parseSentryDsn(dsn);
  if (!parsed) return;

  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    server_name: context.fn,
    environment: Deno.env.get('ENVIRONMENT') || 'production',
    tags: {
      fn: context.fn,
      ...(context.code ? { code: String(context.code) } : {}),
      ...(context.httpStatus ? { http_status: String(context.httpStatus) } : {}),
    },
    extra: { ...context, stack: err.stack },
    exception: { values: [{ type: err.type, value: err.value }] },
  };

  const envelope =
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn }) +
    '\n' +
    JSON.stringify({ type: 'event' }) +
    '\n' +
    JSON.stringify(event) +
    '\n';

  await fetch(parsed.envelopeUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=mindlight-edge/1.0, sentry_key=${parsed.publicKey}`,
    },
    body: envelope,
  });
}

/**
 * Capture a genuine server-side Edge fault. Awaitable so the Sentry POST can
 * complete on the error path, but it never throws; reporting failures must
 * never break the request. Scrubbing happens here, once, so both sinks and
 * the fallback line below only ever see redacted text.
 */
export async function captureEdgeError(error: unknown, context: EdgeErrorContext): Promise<void> {
  const err = scrubErrorShape(toErrorShape(error));
  const safeContext = toSafeContext(context);
  const eventId = crypto.randomUUID().replace(/-/g, '');

  // 1. Structured log line: always, synchronous, reliable.
  try {
    console.error(
      `[edge-error] ${JSON.stringify({ level: 'error', event_id: eventId, ...safeContext, error: err })}`,
    );
  } catch {
    console.error(`[edge-error] ${safeContext.fn}: ${err.type}: ${err.value}`);
  }

  // 2. Best-effort Sentry: never let it throw or block fatally.
  try {
    await sendToSentry(eventId, err, safeContext);
  } catch {
    /* reporting must never break the request path */
  }
}
