/**
 * Security Utilities for Mind Light Edge Functions
 *
 * Provides centralized security controls:
 * - CORS domain restrictions
 * - Database-backed rate limiting
 * - Input validation
 * - Request authentication
 */

import { createClient } from 'npm:@supabase/supabase-js@2.42.0';
import { isAuthorizedServiceCaller } from './supabaseSecretKey.ts';

// Production domains. mindlight.studio is the only live domain; mindlight.app
// was listed here and, as ALLOWED_ORIGINS[0], was sent back to every unknown
// origin. We do not control that domain (found 2026-10-11), so it is gone and
// the fallback below is named rather than positional.
const PRODUCTION_FALLBACK_ORIGIN = 'https://www.mindlight.studio';
const PRODUCTION_ORIGINS = ['https://mindlight.studio', 'https://www.mindlight.studio'];
const ALLOWED_ORIGINS = [
  ...PRODUCTION_ORIGINS,
  'http://localhost:5173', // Local development
  'http://localhost:3000', // Alternative local port
];

/**
 * Get CORS headers with proper origin validation
 */
export function getCorsHeaders(origin: string | null): Record<string, string> {
  const environment = Deno.env.get('ENVIRONMENT');
  const isDevelopment = environment === 'development';
  const loopbackDisabled =
    environment === 'production' || Deno.env.get('DISABLE_LOOPBACK_CORS') === 'true';

  if (isDevelopment) {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const looksRemote =
      supabaseUrl.length > 0 &&
      !supabaseUrl.includes('127.0.0.1') &&
      !supabaseUrl.includes('localhost');
    if (looksRemote) {
      console.warn(
        '[security] ENVIRONMENT=development: CORS is wildcard (*). Do not use this on production Supabase projects.',
      );
    }
  }

  // Loopback origins are development machines by definition: allow ANY local
  // port when not in production (Vite previews run on 5232, 5233, ... and each
  // unlisted port made the browser silently drop the POST after a green
  // preflight, surfacing as "I lost connection" in Phil chat). When
  // ENVIRONMENT=production or DISABLE_LOOPBACK_CORS=true, loopback origins are
  // refused and only PRODUCTION_ORIGINS are whitelisted.
  const isLoopbackOrigin =
    !loopbackDisabled &&
    typeof origin === 'string' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const whitelistedOrigins = loopbackDisabled ? PRODUCTION_ORIGINS : ALLOWED_ORIGINS;

  // In development, allow all origins. In production, validate against whitelist
  const allowedOrigin = isDevelopment
    ? '*'
    : origin && (whitelistedOrigins.includes(origin) || isLoopbackOrigin)
      ? origin
      : PRODUCTION_FALLBACK_ORIGIN;

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-request-id, x-correlation-id',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PUT, DELETE',
    'Access-Control-Max-Age': '86400', // 24 hours
  };
}

/**
 * Simple in-memory rate limiter
 * For local dev and edge function cold starts
 */
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  identifier: string,
  maxRequests: number = 100,
  windowMs: number = 60000,
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = rateLimitStore.get(identifier);

  if (!existing || now > existing.resetAt) {
    const resetAt = now + windowMs;
    rateLimitStore.set(identifier, { count: 1, resetAt });
    return { allowed: true, remaining: maxRequests - 1, resetAt };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count++;
  rateLimitStore.set(identifier, existing);
  return { allowed: true, remaining: maxRequests - existing.count, resetAt: existing.resetAt };
}

/** Outcome of a rate-limit check. */
export type RateLimitOutcome = {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  /**
   * True when the limiter could not reach its counter, so `allowed: false`
   * means "we could not tell", NOT "you are over your limit". Callers must map
   * this to 503 + Retry-After, never to 429: telling a caller they exceeded a
   * quota they did not exceed sends them to support instead of back in a second.
   */
  unavailable?: boolean;
};

/** Message surfaced when the limiter itself is down. Not a denial. */
export const RATE_LIMIT_UNAVAILABLE_MESSAGE =
  'Could not check the rate limit right now. Please retry.';

/**
 * Database-backed rate limiter
 * Use for production workloads to ensure consistency across worker isolates
 *
 * FAILS CLOSED, and that is the whole point of this function.
 *
 * This used to return `allowed: true` on any RPC error, with the reasoning
 * "fail open in case of DB error to prevent service outage". That reasoning is
 * correct for one human clicking a button and inverts for a swarm: the DB
 * contention that trips this check is manufactured by exactly the concurrent
 * agent load the limiter exists to bound, so the faucet opened widest at the
 * one moment it was supposed to close. A caller that cannot be counted cannot
 * be allowed.
 *
 * One retry with a short backoff first, mirroring `requireMembership` in
 * `_shared/philEnterprise.ts`, because a single transient PostgREST blip is not
 * a reason to refuse anyone. Only a persistent failure closes the gate, and it
 * closes it as 503 `unavailable` rather than a 429 denial, so the caller is
 * told to retry rather than told they overspent.
 */
export async function checkRateLimitDb(
  supabase: any,
  identifier: string,
  endpoint: string,
  maxRequests: number = 100,
  windowSeconds: number = 60,
): Promise<RateLimitOutcome> {
  const runRpc = () =>
    supabase.rpc('check_and_increment_rate_limit', {
      ident: identifier,
      ep: endpoint,
      max_reqs: maxRequests,
      window_seconds: windowSeconds,
    });

  let { data, error } = await runRpc();
  let result = Array.isArray(data) ? data[0] : data;

  if (error || !result) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    ({ data, error } = await runRpc());
    result = Array.isArray(data) ? data[0] : data;
  }

  if (error || !result) {
    console.error('Rate limit unavailable (failing closed):', error);
    return {
      allowed: false,
      unavailable: true,
      remaining: 0,
      resetAt: new Date(Date.now() + windowSeconds * 1000),
    };
  }

  return {
    allowed: result.allowed,
    remaining: result.remaining,
    resetAt: new Date(result.reset_at),
  };
}

/**
 * The HTTP response for a refused request, correct for BOTH refusal kinds.
 *
 * Shared so the four call sites cannot drift: a genuine over-quota refusal is
 * 429 RATE_LIMIT_EXCEEDED, and a limiter outage is 503
 * RATE_LIMIT_UNAVAILABLE. Both carry Retry-After.
 *
 * Accepts `resetAt` as a Date OR an epoch-millisecond number because the two
 * limiters disagree: the in-memory `checkRateLimit` returns a number and the
 * database-backed `checkRateLimitDb` returns a Date, and every call site picks
 * between them on the environment. Narrowing this to one of the two would
 * compile against dev and break against prod, or the reverse.
 *
 * The in-memory limiter has no outage mode (its counter is a local Map that
 * cannot fail), so it never sets `unavailable` and always maps to 429.
 */
export function buildRateLimitResponse(
  rateLimit: { allowed: boolean; remaining: number; resetAt: number | Date; unavailable?: boolean },
  headers: Record<string, string> = {},
): Response {
  const resetMs =
    rateLimit.resetAt instanceof Date ? rateLimit.resetAt.getTime() : Number(rateLimit.resetAt);
  const retryAfter = Math.max(1, Math.ceil((resetMs - Date.now()) / 1000));
  const isUnavailable = rateLimit.unavailable === true;

  return new Response(
    JSON.stringify({
      error: isUnavailable ? RATE_LIMIT_UNAVAILABLE_MESSAGE : 'Rate limit exceeded',
      code: isUnavailable ? 'RATE_LIMIT_UNAVAILABLE' : 'RATE_LIMIT_EXCEEDED',
    }),
    {
      status: isUnavailable ? 503 : 429,
      headers: {
        ...headers,
        ...getRateLimitHeaders(rateLimit),
        'Retry-After': retryAfter.toString(),
        'Content-Type': 'application/json',
      },
    },
  );
}

/**
 * Generate rate limit headers for responses
 */
export function getRateLimitHeaders(rateLimit: {
  remaining: number;
  resetAt: number | Date;
}): Record<string, string> {
  const resetEpoch =
    typeof rateLimit.resetAt === 'number'
      ? Math.ceil(rateLimit.resetAt / 1000)
      : Math.ceil(rateLimit.resetAt.getTime() / 1000);
  return {
    'X-RateLimit-Limit': '100',
    'X-RateLimit-Remaining': rateLimit.remaining.toString(),
    'X-RateLimit-Reset': resetEpoch.toString(),
  };
}

/**
 * Input sanitization helpers
 */
export function sanitizeInput(input: any): any {
  if (typeof input === 'string') {
    // Basic XSS prevention - strip potential script tags and dangerous patterns
    return input
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '') // Remove inline event handlers
      .trim();
  }

  if (Array.isArray(input)) {
    return input.map(sanitizeInput);
  }

  if (input && typeof input === 'object') {
    const sanitized: any = {};
    for (const [key, value] of Object.entries(input)) {
      sanitized[key] = sanitizeInput(value);
    }
    return sanitized;
  }

  return input;
}

/**
 * Validate request structure
 */
export function validateRequest(
  req: Request,
  requiredFields: string[] = [],
): {
  isValid: boolean;
  error?: string;
} {
  // Check content type for POST/PUT
  if (['POST', 'PUT'].includes(req.method)) {
    const contentType = req.headers.get('content-type');
    if (!contentType?.includes('application/json')) {
      return {
        isValid: false,
        error: 'Invalid Content-Type. Expected application/json',
      };
    }
  }

  return { isValid: true };
}

/**
 * Extract rate limit identifier from request
 */
export function getRateLimitIdentifier(req: Request, userId?: string | null): string {
  // Prefer user ID for authenticated requests
  if (userId) return `user:${userId}`;

  // Fall back to the connecting IP. The Supabase edge proxy APPENDS the real
  // client IP as the last x-forwarded-for entry; any left-of-it tokens (and
  // cf-connecting-ip — we are not behind Cloudflare) are client-controlled, so
  // trusting the first token let anonymous callers mint a fresh rate-limit
  // bucket per request by rotating the header.
  const forwarded = req.headers.get('x-forwarded-for');
  const ip =
    forwarded
      ?.split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .pop() || 'unknown';

  return `ip:${ip}`;
}

/**
 * Assert that a request comes from a trusted system caller (a pg_cron job or
 * another Edge function) by requiring the service-role key as a bearer token.
 *
 * Internal workers — cron-driven ingest, dispatchers, queue runners, trust
 * recompute — are NOT user-facing and must reject anon and ordinary user
 * callers. pg_cron invokes them via `net.http_post` with
 * `Authorization: Bearer <service_role_key>` (see the verification and outbox
 * cron migrations), so a single bearer check gates every system entrypoint.
 *
 * Throws `Error('Unauthorized')` on any mismatch; callers map that to HTTP 401
 * (the domain router's error normalizer already does this).
 */
export function assertServiceRoleCaller(req: Request): void {
  if (!hasServiceRoleBearer(req)) {
    throw new Error('Unauthorized');
  }
}

/** Boolean variant of {@link assertServiceRoleCaller}. */
export function hasServiceRoleBearer(req: Request): boolean {
  return isAuthorizedServiceCaller(req);
}

/**
 * Security response helper
 */
export function createSecurityResponse(
  message: string,
  status: number = 403,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify({ error: message, status: 'SECURITY_VIOLATION' }), {
    status,
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
  });
}
