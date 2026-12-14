/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/**
 * Signed OAuth `state` for provider connect/callback flows.
 *
 * The provider redirect (e.g. QuickBooks) hits `complete-provider-auth` with an
 * OAuth `code` + a `state` that embeds the target `nonprofit_id`. That request is
 * NOT authenticated by a user JWT, so `nonprofit_id` must not be trusted unless we
 * minted the state ourselves. Without a signature, an attacker can craft
 * `state.nonprofit_id = <victim org>` and bind their provider realm to a workspace
 * they do not own (connector takeover).
 *
 * State stays a JSON object (so the existing `resolveNonprofitId` routing and other
 * adapters keep parsing `nonprofit_id`), with an added HMAC-SHA256 `sig` over a
 * canonical `nonprofit_id\nreturn_url\nts\nonce` string and a TTL on `ts` to bound
 * replay. Verification is constant-time and fails closed.
 */

const DEFAULT_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface OAuthStatePayload {
  nonprofit_id: string;
  return_url: string;
  ts: number;
  nonce: string;
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function canonical(p: {
  nonprofit_id: string;
  return_url: string;
  ts: number;
  nonce: string;
}): string {
  return `${p.nonprofit_id}\n${p.return_url}\n${p.ts}\n${p.nonce}`;
}

async function hmacSha256(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return base64url(new Uint8Array(sig));
}

/** Mint a signed `state` JSON string for an OAuth connect redirect. */
export async function signOAuthState(
  secret: string,
  input: { nonprofitId: string; returnUrl: string },
): Promise<string> {
  if (!secret) throw new Error('OAuth state secret not configured');
  const payload = {
    nonprofit_id: input.nonprofitId,
    return_url: input.returnUrl,
    ts: Date.now(),
    nonce: crypto.randomUUID(),
  };
  const sig = await hmacSha256(secret, canonical(payload));
  return JSON.stringify({ ...payload, sig });
}

export interface VerifiedOAuthState {
  valid: boolean;
  nonprofitId: string | null;
  returnUrl: string | null;
}

/**
 * Verify a signed `state` JSON string. Returns `valid: false` for a missing
 * secret, malformed state, bad signature, or an expired timestamp. Never throws.
 */
export async function verifyOAuthState(
  secret: string,
  state: unknown,
  ttlMs: number = DEFAULT_TTL_MS,
): Promise<VerifiedOAuthState> {
  const fail: VerifiedOAuthState = { valid: false, nonprofitId: null, returnUrl: null };
  if (!secret || typeof state !== 'string' || !state) return fail;

  let parsed: Partial<OAuthStatePayload> & { sig?: unknown };
  try {
    parsed = JSON.parse(state);
  } catch {
    return fail;
  }

  const nonprofit_id = typeof parsed.nonprofit_id === 'string' ? parsed.nonprofit_id : '';
  const return_url = typeof parsed.return_url === 'string' ? parsed.return_url : '';
  const ts = typeof parsed.ts === 'number' ? parsed.ts : 0;
  const nonce = typeof parsed.nonce === 'string' ? parsed.nonce : '';
  const sig = typeof parsed.sig === 'string' ? parsed.sig : '';
  if (!nonprofit_id || !ts || !nonce || !sig) return fail;

  const expected = await hmacSha256(secret, canonical({ nonprofit_id, return_url, ts, nonce }));
  if (!constantTimeEquals(expected, sig)) return fail;
  if (Date.now() - ts > ttlMs) return fail;

  return { valid: true, nonprofitId: nonprofit_id, returnUrl: return_url || null };
}

/** Resolve the secret used to sign/verify OAuth state. */
export function resolveOAuthStateSecret(): string {
  const secret = Deno.env.get('OAUTH_STATE_SECRET')?.trim() ?? '';
  if (secret.length > 0) return secret;

  // No fallback to SUPABASE_SERVICE_ROLE_KEY. That fallback assumed the
  // service-role key is always secret, and on 2026-08-02 the vault entry named
  // `service_role_key` held the PUBLIC anon key for six hours. Under that
  // fallback the OAuth state signing secret would silently have become a value
  // published in every browser bundle, so anyone could have forged a signed
  // `state` and defeated the CSRF binding on every OAuth callback.
  //
  // Reusing one secret for two purposes means the weaker handling wins, and
  // there is no signal when it does. Failing closed is safe here: OAuth is
  // opt-in per workspace and prod currently holds zero connector rows, so this
  // breaks no live flow. Set OAUTH_STATE_SECRET to enable OAuth connectors.
  throw new Error(
    'OAUTH_STATE_SECRET is not set. Refusing to sign or verify OAuth state ' +
      'with a fallback secret: state signing must not share a credential with ' +
      'anything else.',
  );
}
