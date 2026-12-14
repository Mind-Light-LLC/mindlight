/**
 * ===========================================================================
 * DOMAIN ROUTER - Shared Utilities for Consolidated Edge Functions
 * ===========================================================================
 *
 * Provides the common boilerplate for all domain routers:
 *   - CORS handling
 *   - Rate limiting
 *   - Action-based routing
 *   - Error normalization (preserving 4xx contracts, reporting >= 500 crashes)
 *   - Supabase client factory
 *   - Stripe/Google config factories
 */

import {
  getCorsHeaders,
  checkRateLimit,
  checkRateLimitDb,
  buildRateLimitResponse,
  getRateLimitIdentifier,
  getRateLimitHeaders,
  assertServiceRoleCaller,
} from './security.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.39.3';
import { captureEdgeError, type EdgeErrorContext } from './edgeErrorReporter.ts';
import { getSupabaseAdminKey } from './supabaseSecretKey.ts';

export type ActionHandler = (body: Record<string, any>, req: Request) => Promise<any>;

export type DomainRouterErrorCapture = (error: unknown, context: EdgeErrorContext) => Promise<void>;

const SAFE_CORRELATION_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

const STATUS_CODE_DEFAULTS: Readonly<Record<number, string>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  412: 'PRECONDITION_FAILED',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

const RUNTIME_CRASH_ERROR_NAMES: ReadonlySet<string> = new Set([
  'TypeError',
  'ReferenceError',
  'RangeError',
  'SyntaxError',
  'URIError',
  'EvalError',
]);

const AUTH_401_ERROR_NAMES: ReadonlySet<string> = new Set([
  'StaffOpsAuthError',
  'ConnectorAuthError',
  'KindfulAuthError',
]);

const FORBIDDEN_403_ERROR_NAMES: ReadonlySet<string> = new Set([
  'GovernedPolicyDeniedError',
  'HatAccessDeniedError',
]);

const CONFLICT_409_ERROR_NAMES: ReadonlySet<string> = new Set([
  'OwnershipConflictError',
  'StaleRuntimeError',
  'SolicitationInDraftError',
]);

const BAD_REQUEST_400_ERROR_NAMES: ReadonlySet<string> = new Set([
  'ExportRefusal',
  'FinancialSourceClassError',
  'InboundSafetyBlockedError',
  'GrantBudgetConfirmationError',
]);

export function defaultDomainRouterCode(httpStatus: number): string {
  return STATUS_CODE_DEFAULTS[httpStatus] ?? (httpStatus >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST');
}

/**
 * Explicit caller or domain error carrying an HTTP status (`400..599`) and a
 * stable machine-readable error `code`.
 */
export class DomainRouterError extends Error {
  readonly httpStatus: number;
  readonly status: number;
  readonly code: string;

  constructor(message: string, httpStatus = 400, code?: string) {
    super(message);
    this.name = 'DomainRouterError';
    this.httpStatus = httpStatus;
    this.status = httpStatus;
    this.code = code ?? defaultDomainRouterCode(httpStatus);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readExplicitStatus(error: unknown): number | null {
  if (!isRecord(error)) return null;
  const candidate =
    typeof error.httpStatus === 'number'
      ? error.httpStatus
      : typeof error.status === 'number'
        ? error.status
        : error.statusCode;
  if (typeof candidate !== 'number' || !Number.isFinite(candidate)) return null;
  const truncated = Math.trunc(candidate);
  return truncated >= 400 && truncated <= 599 ? truncated : null;
}

function readExplicitCode(error: unknown): string | null {
  if (!isRecord(error) || typeof error.code !== 'string') return null;
  const trimmed = error.code.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** True for raw Postgres 5-char SQLSTATE codes or PostgREST `PGRST*` codes. */
function isRawDatabaseCode(code: string | null): boolean {
  if (!code) return false;
  return /^PGRST\d+$/i.test(code) || /^[0-9A-Z]{5}$/.test(code);
}

/** True when a message exposes raw SQL, schema, or PostgREST internals. */
function hasRawSqlInternals(message: string): boolean {
  if (!message) return false;
  return (
    /\brelation\s+"[^"]+"\s+does\s+not\s+exist\b/i.test(message) ||
    /\bcolumn\s+"[^"]+".*does\s+not\s+exist\b/i.test(message) ||
    /\bfunction\s+[a-z0-9_."()]+\s+does\s+not\s+exist\b/i.test(message) ||
    /\bsyntax\s+error\s+at\s+or\s+near\b/i.test(message) ||
    /\bviolates\s+(?:foreign\s+key|not-null|check|unique|row-level\s+security)\b/i.test(message) ||
    /\bduplicate\s+key\s+value\s+violates\s+unique\s+constraint\b/i.test(message) ||
    /\bnull\s+value\s+in\s+column\s+"[^"]+"\s+violates\s+not-null\b/i.test(message) ||
    /\binvalid\s+input\s+syntax\s+for\s+type\b/i.test(message) ||
    /\bin\s+the\s+schema\s+cache\b/i.test(message) ||
    /\bpgrst\d+\b/i.test(message)
  );
}

function extractRawMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  if (isRecord(error)) {
    for (const field of ['message', 'details', 'hint', 'error'] as const) {
      const val = error[field];
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
  }
  return '';
}

function formatZodIssues(issues: readonly unknown[]): string {
  const parts: string[] = [];
  for (const item of issues) {
    if (!isRecord(item)) continue;
    const msg = typeof item.message === 'string' ? item.message.trim() : '';
    const pathArr = Array.isArray(item.path)
      ? item.path.map((segment) => String(segment)).filter(Boolean)
      : [];
    if (pathArr.length > 0 && msg) {
      parts.push(`${pathArr.join('.')}: ${msg}`);
    } else if (msg) {
      parts.push(msg);
    }
  }
  return parts.join('; ');
}

function defaultPublicMessageForStatus(status: number): string {
  if (status === 401) return 'Unauthorized';
  if (status === 403) return 'Permission denied';
  if (status === 404) return 'Not found';
  if (status === 409) return 'Conflict';
  if (status === 422) return 'Unprocessable request';
  if (status === 429) return 'Too many requests';
  if (status >= 500) return 'Internal server error';
  return 'Request failed';
}

function isRuntimeCrashError(error: unknown, errorName: string): boolean {
  return (
    error instanceof TypeError ||
    error instanceof ReferenceError ||
    error instanceof RangeError ||
    error instanceof SyntaxError ||
    error instanceof URIError ||
    error instanceof EvalError ||
    RUNTIME_CRASH_ERROR_NAMES.has(errorName)
  );
}

function isServerConfigFailureMessage(lower: string): boolean {
  return (
    lower.includes('not configured') ||
    ((lower.includes('api_key') ||
      lower.includes('api key') ||
      lower.includes('secret_key') ||
      lower.includes('secret key') ||
      lower.includes('client_id') ||
      lower.includes('client_secret') ||
      lower.includes('gemini')) &&
      lower.includes('required'))
  );
}

function isCallerValidationMessage(rawMessage: string, lower: string): boolean {
  return (
    lower.includes('is required') ||
    lower.includes('are required') ||
    lower.includes('required.') ||
    /\brequired$/i.test(rawMessage) ||
    rawMessage.startsWith("Missing 'action'") ||
    rawMessage.startsWith('Unknown action:') ||
    /^missing\b/i.test(rawMessage) ||
    /^unknown\s+(?:action|plan|field|type|provider|mode|status|tier|payment)\b/i.test(rawMessage) ||
    /\bmust be\b/i.test(rawMessage) ||
    /^enter (?:a |the )?(?:valid|numeric)\b/i.test(rawMessage) ||
    /^invalid\b/i.test(rawMessage) ||
    lower.includes('invalid ')
  );
}

function isCallerDomainRefusalMessage(lower: string): boolean {
  return (
    lower.includes('requires a plus') ||
    lower.includes('workspace plan') ||
    lower.includes('voice relay is retired') ||
    lower.includes('could not be found') ||
    lower.includes('not found') ||
    lower.includes('unsupported ') ||
    lower.includes('are not supported') ||
    lower.includes('is not supported') ||
    lower.includes('mismatch') ||
    lower.includes('does not match') ||
    lower.includes('did not match') ||
    lower.includes('does not belong') ||
    lower.includes('not yours to change') ||
    lower.includes('no longer on sale') ||
    lower.includes('not on sale') ||
    lower.includes('is archived') ||
    lower.includes('already claimed') ||
    lower.includes('already verified') ||
    lower.includes('already exists') ||
    lower.includes('already cancelled') ||
    lower.includes('verify it with a code') ||
    lower.includes('verify your number') ||
    lower.includes('is not succeeded') ||
    lower.includes('has no stripe customer') ||
    lower.includes('not bound to a signed-in account') ||
    lower.includes('please add a payment method')
  );
}

/**
 * Classify an Edge router error into `{ message, httpStatus, code }`.
 *
 * Preserves explicit 4xx contracts (`DomainRouterError`, explicit `status` /
 * `httpStatus` in `400..499`, Zod validation issues, auth/permission/not-found/
 * conflict/rate-limit errors, and caller validation refusals) while mapping
 * unhandled runtime crashes and raw Postgres/PostgREST server faults to
 * `500 INTERNAL_ERROR` with a sanitized public message.
 */
export function normalizeDomainRouterError(error: unknown): {
  message: string;
  httpStatus: number;
  /** Stable string for clients and logs (not HTTP status). */
  code: string;
} {
  const rawMessage = extractRawMessage(error);
  const lower = rawMessage.toLowerCase();
  const explicitStatus = readExplicitStatus(error);
  const explicitCode = readExplicitCode(error);
  const errorName =
    error instanceof Error
      ? error.name
      : isRecord(error) && typeof error.name === 'string'
        ? error.name
        : '';

  // 1. Explicit DomainRouterError or Error/object carrying numeric status / httpStatus
  if (error instanceof DomainRouterError || explicitStatus !== null) {
    const httpStatus =
      error instanceof DomainRouterError ? error.httpStatus : (explicitStatus ?? 500);
    const safeCode =
      (explicitCode && !isRawDatabaseCode(explicitCode) ? explicitCode : null) ??
      defaultDomainRouterCode(httpStatus);
    if (httpStatus >= 400 && httpStatus <= 499) {
      const message =
        !rawMessage || hasRawSqlInternals(rawMessage)
          ? defaultPublicMessageForStatus(httpStatus)
          : rawMessage;
      return { message, httpStatus, code: safeCode };
    }
    const preserveSafe5xxMessage =
      (error instanceof DomainRouterError && rawMessage && !hasRawSqlInternals(rawMessage)) ||
      (httpStatus === 503 && rawMessage.includes('Could not verify workspace access'));
    return {
      message: preserveSafe5xxMessage ? rawMessage : 'Internal server error',
      httpStatus,
      code: safeCode,
    };
  }

  // 2. Zod / schema validation errors
  const zodIssues = isRecord(error) && Array.isArray(error.issues) ? error.issues : null;
  if (errorName === 'ZodError' || zodIssues !== null) {
    const formatted = zodIssues ? formatZodIssues(zodIssues) : '';
    const message =
      formatted ||
      (rawMessage && !hasRawSqlInternals(rawMessage) ? rawMessage : 'Invalid request payload');
    return { message, httpStatus: 400, code: 'VALIDATION_ERROR' };
  }

  // 3. Unhandled JS runtime crash classes (TypeError, ReferenceError, etc.)
  if (isRuntimeCrashError(error, errorName)) {
    return { message: 'Internal server error', httpStatus: 500, code: 'INTERNAL_ERROR' };
  }

  // 4. Infrastructure membership-lookup outage (503, routed to error aggregator)
  if (rawMessage.includes('Could not verify workspace access')) {
    return {
      message: rawMessage,
      httpStatus: 503,
      code: 'MEMBERSHIP_CHECK_UNAVAILABLE',
    };
  }

  // 5. Authentication / session errors (401)
  if (
    rawMessage === 'Unauthorized' ||
    explicitCode === 'UNAUTHORIZED' ||
    explicitCode === 'PGRST301' ||
    AUTH_401_ERROR_NAMES.has(errorName) ||
    lower.includes('unauthorized') ||
    lower.includes('authentication required') ||
    lower.includes('unauthenticated') ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    lower.includes('auth session missing') ||
    lower.includes('session missing') ||
    lower.includes('invalid refresh token') ||
    lower.includes('token is expired') ||
    lower.includes('token expired') ||
    lower.includes('sign in required') ||
    lower.includes('must be signed in')
  ) {
    const message = !rawMessage || hasRawSqlInternals(rawMessage) ? 'Unauthorized' : rawMessage;
    return { message, httpStatus: 401, code: 'UNAUTHORIZED' };
  }

  // 6. Not found (404)
  if (
    rawMessage === 'Job not found' ||
    explicitCode === 'NOT_FOUND' ||
    (lower.includes('not found') && lower.includes('job'))
  ) {
    const message = !rawMessage || hasRawSqlInternals(rawMessage) ? 'Not found' : rawMessage;
    return { message, httpStatus: 404, code: 'NOT_FOUND' };
  }

  // 7. Authorization / permission / RLS denials (403)
  if (
    rawMessage === 'Forbidden' ||
    explicitCode === 'FORBIDDEN' ||
    explicitCode === '42501' ||
    FORBIDDEN_403_ERROR_NAMES.has(errorName) ||
    rawMessage.includes('You do not have access to this nonprofit workspace') ||
    rawMessage.includes('Your role does not allow this Phil operator action') ||
    rawMessage.includes('Your role does not allow this action') ||
    rawMessage.includes('Phil is not permitted to perform this action') ||
    rawMessage.includes('This change needs your approval before Phil can make it') ||
    rawMessage.includes('Only an organization admin') ||
    lower.includes('require admin privileges') ||
    lower.includes('permission denied') ||
    lower.includes('violates row-level security') ||
    lower.includes('forbidden')
  ) {
    const sanitizeRls =
      explicitCode === '42501' ||
      lower.includes('violates row-level security') ||
      hasRawSqlInternals(rawMessage) ||
      !rawMessage;
    return {
      message: sanitizeRls ? 'Permission denied' : rawMessage,
      httpStatus: 403,
      code: 'FORBIDDEN',
    };
  }

  // 8. Conflict / optimistic-concurrency errors (409)
  if (
    CONFLICT_409_ERROR_NAMES.has(errorName) ||
    explicitCode === 'ownership_conflict' ||
    explicitCode === 'STALE_RUNTIME' ||
    explicitCode === 'CONFLICT'
  ) {
    const code = explicitCode && !isRawDatabaseCode(explicitCode) ? explicitCode : 'CONFLICT';
    const message = !rawMessage || hasRawSqlInternals(rawMessage) ? 'Conflict' : rawMessage;
    return { message, httpStatus: 409, code };
  }

  // 9. Unprocessable entity (422) and Rate limit (429)
  if (explicitCode === 'UNPROCESSABLE_ENTITY') {
    const message =
      !rawMessage || hasRawSqlInternals(rawMessage) ? 'Unprocessable request' : rawMessage;
    return { message, httpStatus: 422, code: 'UNPROCESSABLE_ENTITY' };
  }
  if (errorName === 'RateLimitRetryError' || explicitCode === 'RATE_LIMITED') {
    const message =
      !rawMessage || hasRawSqlInternals(rawMessage) ? 'Too many requests' : rawMessage;
    return { message, httpStatus: 429, code: 'RATE_LIMITED' };
  }

  // 10. Raw Postgres/PostgREST server errors, server config faults, and opaque non-Error throws -> 500
  if (
    isRawDatabaseCode(explicitCode) ||
    hasRawSqlInternals(rawMessage) ||
    isServerConfigFailureMessage(lower) ||
    !(error instanceof Error || typeof error === 'string')
  ) {
    return { message: 'Internal server error', httpStatus: 500, code: 'INTERNAL_ERROR' };
  }

  // 11. Caller input validation errors (400 VALIDATION_ERROR)
  if (
    errorName === 'GrantBudgetValidationError' ||
    explicitCode === 'VALIDATION_ERROR' ||
    isCallerValidationMessage(rawMessage, lower)
  ) {
    return {
      message: rawMessage || 'Invalid request payload',
      httpStatus: 400,
      code: 'VALIDATION_ERROR',
    };
  }

  // 12. Known caller precondition / entitlement refusals (400 BAD_REQUEST)
  if (
    BAD_REQUEST_400_ERROR_NAMES.has(errorName) ||
    explicitCode === 'EXPORT_REFUSED' ||
    explicitCode === 'BAD_REQUEST' ||
    isCallerDomainRefusalMessage(lower)
  ) {
    const code = explicitCode && !isRawDatabaseCode(explicitCode) ? explicitCode : 'BAD_REQUEST';
    return {
      message: rawMessage || 'Request failed',
      httpStatus: 400,
      code,
    };
  }

  // 13. Default: unhandled / unexpected server Error -> 500 INTERNAL_ERROR (sanitized)
  return {
    message: 'Internal server error',
    httpStatus: 500,
    code: 'INTERNAL_ERROR',
  };
}

export interface RouterConfig {
  /** Route name for logging, e.g. 'PLAID-API' */
  name: string;
  /** Map of action names to handler functions */
  actions: Record<string, ActionHandler>;
  /** Rate limit: max requests per window (default 30) */
  rateLimit?: number;
  /** Optional per-action rate-limit overrides (max requests per window) */
  actionRateLimits?: Readonly<Record<string, number>>;
  /** Rate limit window in ms (default 60000) */
  rateLimitWindow?: number;
  /**
   * When true, every non-preflight request must present the service-role key as
   * a bearer token (a pg_cron job or another Edge function). Anon and ordinary
   * user callers are rejected with 401. Use for internal-only workers (ingest,
   * dispatchers, queue producers/consumers, trust recompute) that have no
   * legitimate browser caller.
   */
  requireServiceRole?: boolean;
  /** Optional webhook detector: return true if this request is a webhook */
  isWebhook?: (req: Request) => boolean;
  /** Optional webhook handler */
  webhookHandler?: (req: Request) => Promise<Response>;
  /** Optional error-capture override for 5xx reporting (defaults to captureEdgeError) */
  captureError?: DomainRouterErrorCapture;
}

export function resolveActionRateLimit(
  config: Pick<RouterConfig, 'rateLimit' | 'actionRateLimits'>,
  action: string,
): number {
  const override = config.actionRateLimits?.[action];
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return Math.floor(override);
  }
  return config.rateLimit ?? 30;
}

const getSupabaseUrl = () => Deno.env.get('SUPABASE_URL') ?? '';
const getSupabaseAnonKey = () => Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const isDevelopmentEnvironment = () => Deno.env.get('ENVIRONMENT') === 'development';

function resolveCorrelationId(req: Request): string | undefined {
  const header = req.headers.get('x-correlation-id')?.trim() ?? '';
  return SAFE_CORRELATION_ID_RE.test(header) ? header : undefined;
}

export function getRequestSupabaseClient(req: Request) {
  const authHeader = req.headers.get('Authorization') || `Bearer ${getSupabaseAnonKey()}`;
  return createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    global: { headers: { Authorization: authHeader } },
  });
}

/**
 * Extract the bearer JWT from a request's Authorization header. Returns null
 * if the header is missing, empty, or only contains the project anon key
 * (which has no associated user).
 */
function extractBearerJwt(req: Request): string | null {
  const raw = (req.headers.get('Authorization') || '').trim();
  if (!raw) return null;
  const jwt = raw.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) return null;
  if (jwt === getSupabaseAnonKey()) return null;
  return jwt;
}

/**
 * Peek at a JWT's `role` claim without verifying the signature: cheap client
 * check so we can distinguish "user token" from "anon / service-role token"
 * and skip the round-trip to GoTrue for tokens that definitely aren't users.
 */
function jwtRoleClaim(jwt: string): string | null {
  try {
    const parts = jwt.split('.');
    if (parts.length < 2) return null;
    let payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (payload.length % 4) payload += '=';
    const decoded = JSON.parse(atob(payload));
    if (decoded && typeof decoded.role === 'string') return decoded.role;
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolve the authenticated user for a request. Extracts the JWT from the
 * Authorization header and passes it explicitly to `auth.getUser(jwt)`; this
 * avoids the `AuthSessionMissingError` thrown by supabase-js when called
 * without a persisted session (edge runtimes have none) and without an
 * explicit JWT argument.
 *
 * Returns `null` for unauthenticated / anon-only requests (or when the JWT
 * clearly isn't a user token). Throws for auth-API errors that represent a
 * broken or tampered token (expired JWT, invalid signature) so callers can
 * distinguish "no user" from "broken token".
 */
export function getRequestUser(req: Request): ReturnType<typeof resolveRequestUser> {
  const cached = requestUserMemo.get(req);
  if (cached) return cached;
  const pending = resolveRequestUser(req);
  requestUserMemo.set(req, pending);
  return pending;
}

/** Per-request memo for `getRequestUser`; entries die with their Request. */
const requestUserMemo = new WeakMap<Request, ReturnType<typeof resolveRequestUser>>();

async function resolveRequestUser(req: Request) {
  const jwt = extractBearerJwt(req);
  if (!jwt) return null;

  // Skip GoTrue round-trip for non-user tokens (anon, service_role, etc.).
  const role = jwtRoleClaim(jwt);
  if (role && role !== 'authenticated') return null;

  const supabase = createClient(getSupabaseUrl(), getSupabaseAnonKey());
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(jwt);

  if (error) {
    // "Invalid claim" / "missing sub" happen when a non-user token slips
    // through the role check above; treat as no-user, not a hard failure.
    const message = (error.message || '').toLowerCase();
    if (message.includes('missing sub claim') || message.includes('invalid claim')) {
      return null;
    }
    throw error;
  }

  return user;
}

/**
 * Create a domain router serve handler.
 * All domain routers share this pattern:
 *   POST { action: 'some-action', ...params }
 */
export function createDomainRouter(config: RouterConfig) {
  const reportError = config.captureError ?? captureEdgeError;

  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get('origin');
    const corsHeaders = getCorsHeaders(origin);

    // CORS preflight
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }

    // Service-role gate for internal-only workers. Runs before body parsing and
    // webhook handling so an unauthenticated caller never reaches handler code.
    if (config.requireServiceRole) {
      try {
        assertServiceRoleCaller(req);
      } catch {
        return new Response(JSON.stringify({ error: 'Unauthorized', code: 'UNAUTHORIZED' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // Webhook detection
    if (config.isWebhook && config.webhookHandler && config.isWebhook(req)) {
      return config.webhookHandler(req);
    }

    const correlationId = resolveCorrelationId(req);

    try {
      let parsedBody: unknown;
      try {
        parsedBody = await req.json();
      } catch {
        throw new DomainRouterError('Invalid JSON request body', 400, 'VALIDATION_ERROR');
      }
      if (!isRecord(parsedBody)) {
        throw new DomainRouterError('JSON request body must be an object', 400, 'VALIDATION_ERROR');
      }
      const body = parsedBody;
      const action = typeof body.action === 'string' ? body.action.trim() : '';

      if (!action) {
        const available = Object.keys(config.actions).join(', ');
        throw new DomainRouterError(
          `Missing 'action' field. Available: ${available}`,
          400,
          'VALIDATION_ERROR',
        );
      }

      const user = await getRequestUser(req).catch(() => null);
      const rateLimitId = getRateLimitIdentifier(req, user?.id || null);
      const endpoint = `${config.name}:${action}`;
      const maxRequests = resolveActionRateLimit(config, action);
      const rateLimitWindow = config.rateLimitWindow ?? 60000;
      const rateLimit = isDevelopmentEnvironment()
        ? checkRateLimit(rateLimitId, maxRequests, rateLimitWindow)
        : await checkRateLimitDb(
            getSupabaseClient(),
            rateLimitId,
            endpoint,
            maxRequests,
            Math.ceil(rateLimitWindow / 1000),
          );

      if (!rateLimit.allowed) {
        return buildRateLimitResponse(rateLimit, corsHeaders);
      }

      const handler = config.actions[action];
      if (!handler) {
        const available = Object.keys(config.actions).join(', ');
        throw new DomainRouterError(
          `Unknown action: '${action}'. Available: ${available}`,
          400,
          'VALIDATION_ERROR',
        );
      }

      console.log(`[${config.name}] Action: ${action}`); // pre-commit-guard-allow
      const result = await handler(body, req);

      if (result instanceof Response) {
        if (result.status >= 500) {
          await reportError(
            new DomainRouterError(
              `${config.name} action '${action}' returned HTTP ${result.status}`,
              result.status,
            ),
            {
              fn: config.name,
              code: defaultDomainRouterCode(result.status),
              httpStatus: result.status,
              ...(correlationId ? { correlation_id: correlationId } : {}),
            },
          );
        }
        const mergedHeaders = new Headers(corsHeaders);
        const rateLimitHdrs = getRateLimitHeaders(rateLimit);
        for (const [k, v] of Object.entries(rateLimitHdrs)) mergedHeaders.set(k, v);
        result.headers.forEach((value, key) => {
          mergedHeaders.set(key, value);
        });
        return new Response(result.body, {
          status: result.status,
          statusText: result.statusText,
          headers: mergedHeaders,
        });
      }

      return new Response(JSON.stringify(result), {
        headers: {
          ...corsHeaders,
          ...getRateLimitHeaders(rateLimit),
          'Content-Type': 'application/json',
        },
        status: 200,
      });
    } catch (error) {
      const { message, httpStatus, code } = normalizeDomainRouterError(error);
      // Report genuine server faults (5xx) with the full underlying error to the
      // aggregator; 4xx are expected client errors and stay as lightweight logs.
      if (httpStatus >= 500) {
        await reportError(error, {
          fn: config.name,
          code,
          httpStatus,
          ...(correlationId ? { correlation_id: correlationId } : {}),
        });
      } else {
        console.error(`[${config.name}] Error (${httpStatus} ${code}):`, message);
      }
      return new Response(JSON.stringify({ error: message, code }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: httpStatus,
      });
    }
  };
}

/** Create a Supabase service-role client */
export function getSupabaseClient() {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', getSupabaseAdminKey());
}

/** Get Stripe configuration */
export function getStripeConfig() {
  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
  if (!stripeKey) throw new Error('STRIPE_SECRET_KEY not configured');
  return { stripeKey };
}

/** Get Google OAuth configuration */
export function getGoogleConfig() {
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID');
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET');
  if (!clientId || !clientSecret) throw new Error('Google OAuth credentials not configured');
  return { clientId, clientSecret };
}
