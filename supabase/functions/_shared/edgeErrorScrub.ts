/**
 * Edge error scrubbing: pure text and context redaction for the error path.
 *
 * WHY THIS EXISTS. Two independent probes on 2026-09-16 showed that
 * `edgeErrorReporter.ts` forwarded `error.message`, `error.stack`, the JSON of
 * non-Error objects, and every caller-supplied context key VERBATIM into both
 * sinks: the `[edge-error]` console line and the Sentry envelope. A synthetic
 * email, a bare `Bearer SYNTHETIC_TOKEN_123` and a 16-digit card-shaped run
 * all survived. `domainRouter.ts` passes the raw error object, so a PostgREST
 * duplicate-key error carries `Key (email)=(<donor email>) already exists`
 * straight through. The browser side has scrubbed on the way out since the
 * 2026-07 Sentry work (`src/lib/monitoringScrub.ts`); this is the edge half.
 *
 * This module is deliberately dependency-free: no imports, no `Deno` globals,
 * so it can be unit-tested cheaply and reused by any sink. Headers, cookies,
 * query strings and bodies are never captured by the reporter at all; keep
 * that so. Scrubbing here is the second line, not the first.
 */

export const EDGE_REDACTED = '[redacted]';

/** Context keys the reporter needs for triage. Never dropped, values still scrubbed. */
const ALWAYS_KEPT_KEYS = new Set(['fn', 'code', 'httpStatus', 'correlation_id']);

/**
 * A key is sensitive when it IS one of these words or ENDS in one behind a
 * separator (`user_email`, `donor.phone`, `card-pan`). CamelCase keys are
 * normalised to snake_case before the test so `userEmail` matches too.
 */
export const SENSITIVE_KEY_RE =
  /(?:^|[_.-])(?:email|phone|token|authorization|apikey|api_key|secret|password|card|pan|ssn|cookie)$/i;

const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** `Bearer <token>` with whitespace, `:` or `=` between; the token is 6+ chars. */
const BEARER_RE = /\b(bearer)(?:\s+|\s*[:=]\s*)["']?[A-Za-z0-9._~+/=-]{6,}["']?/gi;
/**
 * `key=value`, `key: value` and the JSON-quoted `"key":"value"` where the key
 * names a credential. The key survives, the value goes. The quoted form matters
 * because non-Error objects and deeper context levels reach the sinks as
 * `JSON.stringify` output, where every key is quoted.
 */
const SECRET_ASSIGNMENT_RE =
  /(^|[^A-Za-z0-9_])(["']?)(token|api[_-]?key|apikey|secret|password|authorization|bearer|cookie|session)\2\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{6,}["']?/gi;
/**
 * 13 to 19 digit runs are card-length. Only runs that pass Luhn are redacted,
 * so epoch timestamps and numeric ids are usually left readable. Luhn accepts
 * roughly one random run in ten, so an occasional timestamp will be redacted;
 * that is the safe direction.
 */
const CARD_LENGTH_RUN_RE = /\b\d{13,19}\b/g;

/** Standard Luhn mod-10 check over a digit string. */
function passesLuhn(digits: string): boolean {
  let sum = 0;
  let doubleIt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (doubleIt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    doubleIt = !doubleIt;
  }
  return sum % 10 === 0;
}

/** Redact identifiers and credentials inside free text, leaving the rest readable. */
export function scrubEdgeText(value: string): string {
  return value
    .replace(JWT_RE, EDGE_REDACTED)
    .replace(EMAIL_RE, EDGE_REDACTED)
    .replace(BEARER_RE, (_match, word: string) => `${word} ${EDGE_REDACTED}`)
    .replace(
      SECRET_ASSIGNMENT_RE,
      (_match, pre: string, quote: string, key: string) =>
        `${pre}${quote}${key}${quote}=${EDGE_REDACTED}`,
    )
    .replace(CARD_LENGTH_RUN_RE, (run) => (passesLuhn(run) ? EDGE_REDACTED : run));
}

function isSensitiveKey(key: string): boolean {
  const snake = key.replace(/([a-z0-9])([A-Z])/g, '$1_$2');
  return SENSITIVE_KEY_RE.test(snake);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Anything that is not a string or primitive becomes scrubbed JSON text. */
function scrubStringified(value: unknown): string {
  try {
    const json = JSON.stringify(value);
    return scrubEdgeText(typeof json === 'string' ? json : String(value));
  } catch {
    return scrubEdgeText(String(value));
  }
}

function scrubLeaf(value: unknown): unknown {
  if (typeof value === 'string') return scrubEdgeText(value);
  if (value === null || value === undefined) return value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  return scrubStringified(value);
}

function scrubEntries(source: Record<string, unknown>, nested: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(source)) {
    if (!ALWAYS_KEPT_KEYS.has(key) && isSensitiveKey(key)) continue;
    if (!nested && isPlainObject(entry)) {
      out[key] = scrubEntries(entry, true);
      continue;
    }
    out[key] = scrubLeaf(entry);
  }
  return out;
}

/**
 * Scrub a caller-supplied error context. Sensitive keys are DROPPED (their
 * values were never triage material), string values are scrubbed, plain
 * objects are walked one level down, and everything else non-primitive is
 * stringified and scrubbed so a nested array or class instance cannot smuggle
 * a value past the walk.
 */
export function scrubEdgeContext(context: Record<string, unknown>): Record<string, unknown> {
  return scrubEntries(context, false);
}

export interface EdgeErrorShape {
  type: string;
  value: string;
  stack?: string;
}

/**
 * Scrub the message and the whole stack string. Unlike the browser scrubber,
 * the stack is scrubbed here: a Deno stack's first line repeats the message,
 * and an Error thrown with an interpolated record puts that record on it.
 */
export function scrubErrorShape(shape: EdgeErrorShape): EdgeErrorShape {
  const out: EdgeErrorShape = { type: shape.type, value: scrubEdgeText(shape.value) };
  if (typeof shape.stack === 'string') out.stack = scrubEdgeText(shape.stack);
  return out;
}
