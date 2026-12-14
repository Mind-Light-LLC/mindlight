/**
 * Verify an OAuth access token presented to the Mind Light MCP server (MCP-03).
 *
 * WHAT THIS ACCEPTS. A compact JWS signed by the Supabase Auth issuer with an
 * asymmetric key from its published JWKS (ES256 or RS256), unexpired, issued
 * by exactly the configured issuer, carrying a `client_id` (Supabase stamps it
 * on every OAuth-issued token) and an audience that contains the canonical MCP
 * resource URI EXACTLY.
 *
 * WHY THE AUDIENCE RULE IS THE WHOLE POINT. Supabase documents OAuth access
 * tokens as ordinary Supabase JWTs, which by default carry
 * `aud: "authenticated"` and are accepted by every Supabase data API. A token
 * that only says `authenticated` proves a login, not that the person sent it to
 * this server, and the same token would read tables directly. So
 * `aud: authenticated` is refused here even with a valid signature, and the
 * launch gate in docs/engineering/MCP_OAUTH_DESIGN.md (a custom access token
 * hook that binds MCP tokens to this resource, proven against the data APIs)
 * stays the thing that decides whether OAuth may be switched on.
 *
 * HS256 is refused on purpose: a shared-secret token is one the server could
 * have minted itself, and this project signs with an ES256 key (JWKS read
 * 2026-10-11).
 *
 * WebCrypto only, no dependency: the edge bundle has a size ceiling and no JWT
 * library in its tree. Everything with I/O (the JWKS fetch, the clock) is
 * injected so the tests run with no network.
 *
 * No `any`. No em dashes.
 */

export type Jwk = JsonWebKey & { kid?: string; alg?: string; use?: string };

/** Returns the issuer's current signing keys. Throws when they cannot be read. */
export type FetchJwks = () => Promise<readonly Jwk[]>;

export type OAuthTokenConfig = {
  /** e.g. `https://<project>.supabase.co/auth/v1`, compared byte for byte. */
  issuer: string;
  /** The canonical MCP resource URI the token must name in `aud`. */
  resource: string;
  fetchJwks: FetchJwks;
  /** Seconds since the epoch. Defaults to the wall clock. */
  now?: () => number;
  /** Allowed clock skew in seconds. */
  leewaySeconds?: number;
};

export type VerifiedOAuthToken = {
  userId: string;
  clientId: string;
  expiresAt: number;
};

/** Every refusal is a reason a log line can carry. None of them echo the token. */
export type OAuthTokenRefusal =
  | 'malformed'
  | 'unsupported_alg'
  | 'unknown_key'
  | 'jwks_unavailable'
  | 'bad_signature'
  | 'wrong_issuer'
  | 'wrong_audience'
  | 'expired'
  | 'not_yet_valid'
  | 'missing_client'
  | 'missing_subject';

export type OAuthTokenResult =
  { ok: true; token: VerifiedOAuthToken } | { ok: false; reason: OAuthTokenRefusal };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Alg = 'ES256' | 'RS256';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function base64UrlToBytes(segment: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(segment)) return null;
  const padded =
    segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function decodeJsonSegment(segment: string): Record<string, unknown> | null {
  const bytes = base64UrlToBytes(segment);
  if (!bytes) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

type AlgParams = {
  key: EcKeyImportParams | RsaHashedImportParams;
  verify: EcdsaParams | AlgorithmIdentifier;
};

function importParams(alg: Alg): AlgParams {
  return alg === 'ES256'
    ? { key: { name: 'ECDSA', namedCurve: 'P-256' }, verify: { name: 'ECDSA', hash: 'SHA-256' } }
    : {
        key: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        verify: { name: 'RSASSA-PKCS1-v1_5' },
      };
}

function keyMatches(jwk: Jwk, alg: Alg, kid: string | undefined): boolean {
  if (jwk.use !== undefined && jwk.use !== 'sig') return false;
  if (jwk.alg !== undefined && jwk.alg !== alg) return false;
  if (alg === 'ES256' && (jwk.kty !== 'EC' || jwk.crv !== 'P-256')) return false;
  if (alg === 'RS256' && jwk.kty !== 'RSA') return false;
  return kid === undefined || jwk.kid === kid;
}

function audienceOf(claims: Record<string, unknown>): string[] {
  const aud = claims.aud;
  if (typeof aud === 'string') return [aud];
  if (Array.isArray(aud)) return aud.filter((a): a is string => typeof a === 'string');
  return [];
}

export async function verifyOAuthAccessToken(
  raw: string,
  config: OAuthTokenConfig,
): Promise<OAuthTokenResult> {
  const expectedIssuer = config.issuer.trim();
  const expectedResource = config.resource.trim();
  if (expectedIssuer.length === 0) return { ok: false, reason: 'wrong_issuer' };
  if (expectedResource.length === 0) return { ok: false, reason: 'wrong_audience' };

  const parts = raw.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'malformed' };
  const [headerSeg, payloadSeg, signatureSeg] = parts;
  const header = decodeJsonSegment(headerSeg);
  const claims = decodeJsonSegment(payloadSeg);
  const signature = base64UrlToBytes(signatureSeg);
  if (!header || !claims || !signature) return { ok: false, reason: 'malformed' };

  const alg = header.alg;
  if (alg !== 'ES256' && alg !== 'RS256') return { ok: false, reason: 'unsupported_alg' };
  const kid = typeof header.kid === 'string' ? header.kid : undefined;

  let keys: readonly Jwk[];
  try {
    keys = await config.fetchJwks();
  } catch {
    return { ok: false, reason: 'jwks_unavailable' };
  }
  const jwk = keys.find((k) => keyMatches(k, alg, kid));
  if (!jwk) return { ok: false, reason: 'unknown_key' };

  const params = importParams(alg);
  let valid = false;
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, params.key, false, ['verify']);
    const signed = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
    valid = await crypto.subtle.verify(params.verify, key, signature, signed);
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: 'bad_signature' };

  // Claims are checked only after the signature holds, so nothing unsigned
  // decides a refusal reason that a caller could probe.
  if (claims.iss !== expectedIssuer) return { ok: false, reason: 'wrong_issuer' };
  if (!audienceOf(claims).includes(expectedResource)) {
    return { ok: false, reason: 'wrong_audience' };
  }

  const now = (config.now ?? (() => Math.floor(Date.now() / 1000)))();
  const rawLeeway = config.leewaySeconds ?? 30;
  const leeway = Number.isFinite(rawLeeway) ? Math.max(0, Math.min(rawLeeway, 300)) : 30;
  const exp = claims.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp) || exp + leeway <= now) {
    return { ok: false, reason: 'expired' };
  }
  const nbf = claims.nbf;
  if (
    nbf !== undefined &&
    (typeof nbf !== 'number' || !Number.isFinite(nbf) || nbf - leeway > now)
  ) {
    return { ok: false, reason: 'not_yet_valid' };
  }
  const iat = claims.iat;
  if (
    iat !== undefined &&
    (typeof iat !== 'number' || !Number.isFinite(iat) || iat - leeway > now)
  ) {
    return { ok: false, reason: 'not_yet_valid' };
  }

  const clientId = typeof claims.client_id === 'string' ? claims.client_id.trim() : '';
  if (clientId.length === 0 || clientId.length > 255 || /[\p{Cc}\p{Cf}]/u.test(clientId)) {
    return { ok: false, reason: 'missing_client' };
  }
  const sub = typeof claims.sub === 'string' ? claims.sub : '';
  if (!UUID.test(sub)) return { ok: false, reason: 'missing_subject' };

  return { ok: true, token: { userId: sub, clientId, expiresAt: exp } };
}

/** The issuer's JWKS, read over the network and cached for `ttlMs`. */
export function cachedJwks(
  url: string,
  fetchImpl: typeof fetch = fetch,
  ttlMs = 10 * 60 * 1000,
): FetchJwks {
  let cached: { keys: readonly Jwk[]; at: number } | null = null;
  return async () => {
    if (cached && Date.now() - cached.at < ttlMs) return cached.keys;
    const res = await fetchImpl(url, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`JWKS read answered ${res.status}`);
    const body: unknown = await res.json();
    const keys: Jwk[] =
      isRecord(body) && Array.isArray(body.keys)
        ? body.keys.filter(isRecord).map((k) => k as Jwk)
        : [];
    if (keys.length === 0) throw new Error('JWKS carried no keys');
    cached = { keys, at: Date.now() };
    return keys;
  };
}
