import type { Breadcrumb, ErrorEvent } from '@sentry/react';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PII SCRUBBING FOR OUTBOUND ERROR REPORTS
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This product holds donor and beneficiary records. Everything here runs on
 * the way OUT of the browser, inside Sentry's `beforeSend` / `beforeBreadcrumb`
 * hooks, so a payload that was not scrubbed never leaves the device.
 *
 * The four carriers below are not hypothetical. Each one is live in this app:
 *
 * 1. QUERY STRINGS AND URL FRAGMENTS (`scrubUrl`). Every value is replaced
 *    unless its key is on SAFE_QUERY_KEYS. Real carriers in this codebase:
 *      - `?token=`                     workspace invite tokens (a credential)
 *      - `?code=` / `?state=`          OAuth authorization codes
 *      - `?session_id=`                Stripe Checkout sessions
 *      - `?email=` `?name=` `?company=`  onboarding prefill
 *      - `#access_token=` `#refresh_token=`  Supabase auth redirects
 *      - Supabase PostgREST encodes FILTER VALUES in the query string, so a
 *        lookup such as `/rest/v1/donors?email=eq.<donor email>` lands
 *        verbatim in Sentry's automatic fetch/xhr breadcrumbs.
 *
 * 2. `ui.click` BREADCRUMB TARGETS (`scrubDomTarget`). Sentry's DOM serializer
 *    (`_htmlElementAsString`, @sentry/core) appends `aria-label`, `title`,
 *    `alt` and `name` for every element in the clicked ancestor chain, and no
 *    `Sentry.init` option turns that off. This app binds donor names into
 *    `aria-label` on receipt rows and uploaded FILE NAMES into an attachment
 *    thumbnail's `aria-label`/`title` (the same vector the 2026-07-27 PostHog
 *    autocapture audit found). We keep the tag/id/class skeleton, which is what
 *    triage actually needs, and redact the attribute values.
 *
 * 3. REQUEST BODIES, COOKIES AND HEADERS are deleted outright. A form value or
 *    a session cookie has no triage value that justifies the exposure.
 *
 * 4. FREE TEXT (`scrubText`): emails, US phone numbers, JWTs, bare
 *    `Bearer <token>` values, `key=value` secrets and Luhn-valid card-length
 *    digit runs, applied to messages, exception values, breadcrumb messages and
 *    `extra`. Stack FRAMES are deliberately left alone: they carry file paths,
 *    not user records, and mangling them destroys the report's whole purpose.
 *    The bearer and card rules mirror the edge scrubber
 *    (`supabase/functions/_shared/edgeErrorScrub.ts`, T414) so both sides of
 *    the wire redact the same shapes.
 */

export const REDACTED = '[redacted]';

/**
 * Query keys whose values carry no identifier. Everything not on this list is
 * redacted, so a new param added anywhere in the app is private by default.
 */
const SAFE_QUERY_KEYS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'tab',
  'dtab',
  'view',
  'page',
  'layout',
  'embed',
  'preview',
  'legacy',
  'persona',
  'auth',
  'type',
  'reason',
  'checkout',
  'newworkspace',
  'qb_connected',
]);

/** Object keys that are dropped wherever they appear in `extra` / breadcrumb data. */
const SENSITIVE_KEYS = new Set([
  'email',
  'phone',
  'password',
  'token',
  'access_token',
  'refresh_token',
  'apikey',
  'api_key',
  'secret',
  'authorization',
  'ssn',
  'address',
  'full_name',
  'first_name',
  'last_name',
  'donor_name',
]);

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// No lookbehind: this module must parse in every browser that can throw an error.
const US_PHONE_RE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g;
const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
/** `Bearer <token>` with whitespace, `:` or `=` between; the token is 6+ chars. */
const BEARER_RE = /\b(bearer)(?:\s+|\s*[:=]\s*)["']?[A-Za-z0-9._~+/=-]{6,}["']?/gi;
/** `key=value`, `key: value` and the JSON-quoted `"key":"value"` form; the key survives. */
const SECRET_ASSIGNMENT_RE =
  /(^|[^A-Za-z0-9_])(["']?)(token|api[_-]?key|apikey|secret|password|authorization|bearer)\2\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{6,}["']?/gi;
/**
 * 13 to 19 digit runs are card-length. Only runs that pass Luhn are redacted so
 * epoch timestamps and numeric ids usually stay readable; Luhn accepts about
 * one random run in ten, and that occasional false positive is the safe side.
 */
const CARD_LENGTH_RUN_RE = /\b\d{13,19}\b/g;
const DOM_ATTR_RE = /\[(aria-label|title|alt|name)="[^"]*"\]/g;

/** Standard Luhn mod-10 check over a digit string. */
const passesLuhn = (digits: string): boolean => {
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
};

/** Redact identifiers inside a free-text string, leaving the rest readable. */
export const scrubText = (value: string): string =>
  value
    .replace(JWT_RE, REDACTED)
    .replace(EMAIL_RE, REDACTED)
    .replace(US_PHONE_RE, REDACTED)
    .replace(BEARER_RE, (_match, word: string) => `${word} ${REDACTED}`)
    .replace(
      SECRET_ASSIGNMENT_RE,
      (_match, pre: string, quote: string, key: string) =>
        `${pre}${quote}${key}${quote}=${REDACTED}`,
    )
    .replace(CARD_LENGTH_RUN_RE, (run) => (passesLuhn(run) ? REDACTED : run));

/** Redact the values of an `a=1&b=2` pair string, keeping the keys for triage. */
export const scrubPairString = (pairs: string): string =>
  pairs
    .split('&')
    .map((pair) => {
      const eq = pair.indexOf('=');
      if (eq === -1) return pair;
      const key = pair.slice(0, eq);
      if (!SAFE_QUERY_KEYS.has(key.toLowerCase())) return `${key}=${REDACTED}`;
      return `${key}=${scrubText(pair.slice(eq + 1))}`;
    })
    .join('&');

/** Keep origin + path, redact every non-allowlisted query and fragment value. */
export const scrubUrl = (value: string): string => {
  if (!value) return value;

  const hashAt = value.indexOf('#');
  const head = hashAt === -1 ? value : value.slice(0, hashAt);
  const fragment = hashAt === -1 ? '' : value.slice(hashAt + 1);

  const queryAt = head.indexOf('?');
  const path = queryAt === -1 ? head : head.slice(0, queryAt);
  const query = queryAt === -1 ? '' : head.slice(queryAt + 1);

  let out = scrubText(path);
  if (queryAt !== -1) out += `?${scrubPairString(query)}`;
  if (hashAt !== -1) {
    out += `#${fragment.includes('=') ? scrubPairString(fragment) : scrubText(fragment)}`;
  }
  return out;
};

/** Keep the element skeleton, redact the attribute values Sentry appends. */
export const scrubDomTarget = (target: string): string =>
  target.replace(DOM_ATTR_RE, (_match, attr: string) => `[${attr}="${REDACTED}"]`);

const MAX_DEPTH = 4;

/** Recursively scrub strings and drop sensitive keys from arbitrary context data. */
export const scrubValue = (value: unknown, depth = 0): unknown => {
  if (typeof value === 'string') return scrubText(value);
  if (value === null || typeof value !== 'object' || depth >= MAX_DEPTH) return value;
  if (Array.isArray(value)) return value.map((entry) => scrubValue(entry, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? REDACTED : scrubValue(entry, depth + 1);
  }
  return out;
};

/** Bodies and serialized inputs never carry enough triage value to justify the risk. */
const DROPPED_BREADCRUMB_DATA_KEYS = ['body', 'input', 'response', 'arguments', 'value'];

export const scrubMonitoringBreadcrumb = (crumb: Breadcrumb): Breadcrumb => {
  const next: Breadcrumb = { ...crumb };

  if (typeof next.message === 'string') {
    next.message = next.category?.startsWith('ui.')
      ? scrubDomTarget(next.message)
      : scrubText(next.message);
  }

  if (next.data && typeof next.data === 'object') {
    const data: Record<string, unknown> = { ...next.data };
    for (const key of ['url', 'from', 'to']) {
      if (typeof data[key] === 'string') data[key] = scrubUrl(data[key] as string);
    }
    for (const key of DROPPED_BREADCRUMB_DATA_KEYS) delete data[key];
    next.data = scrubValue(data, 1) as Record<string, unknown>;
  }

  return next;
};

export const scrubMonitoringEvent = (event: ErrorEvent): ErrorEvent => {
  const next: ErrorEvent = { ...event };

  if (next.request) {
    const request = { ...next.request };
    if (typeof request.url === 'string') request.url = scrubUrl(request.url);
    if (typeof request.query_string === 'string') {
      request.query_string = scrubPairString(request.query_string);
    } else if (request.query_string) {
      delete request.query_string;
    }
    delete request.data;
    delete request.cookies;
    delete request.headers;
    next.request = request;
  }

  if (typeof next.message === 'string') next.message = scrubText(next.message);

  if (next.exception?.values) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((value) =>
        typeof value.value === 'string' ? { ...value, value: scrubText(value.value) } : value,
      ),
    };
  }

  if (next.extra) next.extra = scrubValue(next.extra, 1) as Record<string, unknown>;
  if (next.breadcrumbs) next.breadcrumbs = next.breadcrumbs.map(scrubMonitoringBreadcrumb);

  return next;
};
