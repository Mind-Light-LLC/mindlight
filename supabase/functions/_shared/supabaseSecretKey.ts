/**
 * Shared Supabase secret-key and dual-accept service caller authorization
 * helper for Edge Functions.
 *
 * Supports zero-downtime cutover from legacy `SUPABASE_SERVICE_ROLE_KEY` JWTs
 * to modern `sb_secret_*` keys (`SUPABASE_SECRET_KEY` and
 * `SUPABASE_SECRET_KEYS`, auto-injected by Supabase Edge Runtime).
 *
 * Rules:
 * - Modern `sb_secret_*` keys are presented on the `apikey` header (never as a
 *   JWT in `Authorization: Bearer`).
 * - During the overlap window, the legacy service-role JWT is still accepted
 *   via `Authorization: Bearer <token>` or `apikey`.
 * - Every comparison is constant-time and fails closed when no key is configured.
 *
 * No `any`. No em dashes. Strict Deno.
 */

const SECRET_KEY_PREFIX = 'sb_secret_';
const TEXT_ENCODER = new TextEncoder();

function readEnv(name: string): string {
  return (Deno.env.get(name) ?? '').trim();
}

function isModernSecretKey(value: string): boolean {
  return value.startsWith(SECRET_KEY_PREFIX) && value.length > SECRET_KEY_PREFIX.length;
}

/**
 * Parse `SUPABASE_SECRET_KEYS` into modern `sb_secret_*` entries.
 * Supports:
 * - JSON array of strings: `["sb_secret_a", "sb_secret_b"]`
 * - JSON object mapping names to strings: `{"automations-v1": "sb_secret_a"}`
 * - Comma-separated list: `"sb_secret_a, sb_secret_b"`
 */
export function parseSecretKeyList(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const candidates: string[] = [];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string') candidates.push(item.trim());
        }
      } else if (parsed !== null && typeof parsed === 'object') {
        for (const value of Object.values(parsed as Record<string, unknown>)) {
          if (typeof value === 'string') candidates.push(value.trim());
        }
      }
    } catch {
      // Fall through to comma-separated parsing for malformed JSON.
    }
  }

  if (candidates.length === 0) {
    for (const part of trimmed.split(',')) {
      const entry = part.trim();
      if (entry) candidates.push(entry);
    }
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const candidate of candidates) {
    if (isModernSecretKey(candidate) && !seen.has(candidate)) {
      seen.add(candidate);
      result.push(candidate);
    }
  }
  return result;
}

/**
 * Return all configured modern `sb_secret_*` keys from `SUPABASE_SECRET_KEY`
 * and `SUPABASE_SECRET_KEYS`, deduplicated in priority order.
 */
export function getConfiguredSecretKeys(): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();

  const single = readEnv('SUPABASE_SECRET_KEY');
  if (isModernSecretKey(single)) {
    seen.add(single);
    keys.push(single);
  }

  for (const entry of parseSecretKeyList(readEnv('SUPABASE_SECRET_KEYS'))) {
    if (!seen.has(entry)) {
      seen.add(entry);
      keys.push(entry);
    }
  }

  return keys;
}

/**
 * Constant-time UTF-8 string comparison that does not short-circuit on length
 * or first-byte mismatch. Empty strings always return false (fail closed).
 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = TEXT_ENCODER.encode(a);
  const bufB = TEXT_ENCODER.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Resolve the admin/service key for server-side Supabase client construction:
 * 1. `SUPABASE_SECRET_KEY` (if non-empty)
 * 2. First `sb_secret_*` entry from `SUPABASE_SECRET_KEYS`
 * 3. Legacy `SUPABASE_SERVICE_ROLE_KEY` fallback during cutover
 */
export function getSupabaseAdminKey(): string {
  const direct = readEnv('SUPABASE_SECRET_KEY');
  if (direct) return direct;

  const listKeys = parseSecretKeyList(readEnv('SUPABASE_SECRET_KEYS'));
  if (listKeys.length > 0) return listKeys[0];

  return readEnv('SUPABASE_SERVICE_ROLE_KEY');
}

/**
 * Build outbound HTTP auth headers for Edge-to-Edge service calls.
 * Modern `sb_secret_*` keys are sent on `apikey` only (never `Authorization: Bearer`);
 * legacy JWTs are sent on both `apikey` and `Authorization: Bearer` during overlap.
 */
export function buildServiceAuthHeaders(
  key: string = getSupabaseAdminKey(),
): Record<string, string> {
  const trimmed = key.trim();
  if (!trimmed) return {};
  return isModernSecretKey(trimmed)
    ? { apikey: trimmed }
    : { apikey: trimmed, Authorization: `Bearer ${trimmed}` };
}

function extractBearerToken(req: Request): string {
  const header = (req.headers.get('Authorization') ?? '').trim();
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

/**
 * Verify that an inbound request comes from an authorized service caller.
 * Accepts (using constant-time comparison):
 *   a) `apikey` header matching any configured `sb_secret_*` key
 *      (`SUPABASE_SECRET_KEY` or `SUPABASE_SECRET_KEYS`), OR
 *   b) `Authorization: Bearer <token>` or `apikey` header matching the legacy
 *      `SUPABASE_SERVICE_ROLE_KEY` during the overlap window.
 *
 * Fails closed when no keys are configured or when headers are missing/wrong.
 */
export function isAuthorizedServiceCaller(req: Request): boolean {
  const apiKeyHeader = (req.headers.get('apikey') ?? '').trim();
  const bearerToken = extractBearerToken(req);

  let matched = false;

  if (apiKeyHeader) {
    const secretKeys = getConfiguredSecretKeys();
    for (const secretKey of secretKeys) {
      if (timingSafeEqual(apiKeyHeader, secretKey)) {
        matched = true;
      }
    }
  }

  const legacyKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (legacyKey) {
    if (bearerToken && timingSafeEqual(bearerToken, legacyKey)) {
      matched = true;
    }
    if (apiKeyHeader && timingSafeEqual(apiKeyHeader, legacyKey)) {
      matched = true;
    }
  }

  return matched;
}
