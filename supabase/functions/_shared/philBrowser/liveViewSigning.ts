/**
 * AgentCore Browser Live View URL signing (us-west-2 VPC) and deterministic
 * KMS-encrypted per-(nonprofit_id, portal_domain) browser profile refs (Cell 2).
 *
 * Pure Deno / Web Crypto TypeScript, no I/O. Zero `any`, zero em dashes.
 */

export const AGENTCORE_REGION = 'us-west-2' as const;
export const AGENTCORE_NETWORK_MODE = 'VPC' as const;
export const LIVE_VIEW_URL_TTL_SECONDS = 300 as const;
export const IDLE_HIBERNATE_MS = 15 * 60 * 1000;
export const DEFAULT_LIVE_VIEW_BASE_URL =
  'https://live-view.agentcore.us-west-2.amazonaws.com/sessions' as const;

export type BrowserLoginScope = 'org_shared' | 'personal_owner';

export interface EncryptedBrowserProfileRef {
  profile_ref: string;
  nonprofit_id: string;
  portal_domain: string;
  login_scope: BrowserLoginScope;
  owner_user_id: string | null;
  encryption: 'aws_kms_sse';
  region: typeof AGENTCORE_REGION;
}

export interface SignedLiveViewUrl {
  url: string;
  expires_at: string;
}

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizePortalDomain(domain: string): string {
  const trimmed = domain.trim().toLowerCase().replace(/\.$/, '');
  if (!trimmed || trimmed.length > 253 || !/^[a-z0-9.-]+$/.test(trimmed)) return '';
  return trimmed;
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return toHex(new Uint8Array(buf));
}

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return toHex(new Uint8Array(sig));
}

/**
 * Deterministic opaque KMS-encrypted browser profile reference matching
 * infra/aws/lambda/philBrowserRunner/liveViewSigning.mjs.
 */
export async function buildEncryptedProfileRef(params: {
  nonprofitId: string;
  portalDomain: string;
  loginScope: BrowserLoginScope;
  ownerUserId?: string | null;
}): Promise<
  { ok: true; value: EncryptedBrowserProfileRef } | { ok: false; error: 'invalid_request' }
> {
  const orgId = params.nonprofitId.trim();
  const domain = normalizePortalDomain(params.portalDomain);
  if (!orgId || !domain) return { ok: false, error: 'invalid_request' };
  const owner = params.ownerUserId?.trim() || null;
  if (params.loginScope === 'personal_owner' && !owner) {
    return { ok: false, error: 'invalid_request' };
  }
  const seed =
    params.loginScope === 'personal_owner'
      ? `${orgId}|${domain}|personal_owner|${owner}`
      : `${orgId}|${domain}|org_shared`;
  const digest = (await sha256Hex(seed)).slice(0, 16);
  return {
    ok: true,
    value: {
      profile_ref: `kms-profile:${orgId}:${domain}:${params.loginScope}:${digest}`,
      nonprofit_id: orgId,
      portal_domain: domain,
      login_scope: params.loginScope,
      owner_user_id: params.loginScope === 'personal_owner' ? owner : null,
      encryption: 'aws_kms_sse',
      region: AGENTCORE_REGION,
    },
  };
}

/** Mints a short-lived HMAC-SHA256 signed Live View URL bound to us-west-2 VPC. */
export async function signLiveViewUrl(params: {
  baseUrl?: string;
  sessionId: string;
  nonprofitId: string;
  actorUserId: string;
  portalDomain: string;
  secret: string;
  nowMs?: number;
  ttlSeconds?: number;
}): Promise<SignedLiveViewUrl | null> {
  const secret = params.secret.trim();
  const baseUrl = params.baseUrl?.trim() || DEFAULT_LIVE_VIEW_BASE_URL;
  const domain = normalizePortalDomain(params.portalDomain);
  const sid = params.sessionId.trim();
  const orgId = params.nonprofitId.trim();
  const actor = params.actorUserId.trim();
  if (!secret || !sid || !orgId || !actor || !domain) return null;

  let parsedBase: URL;
  try {
    parsedBase = new URL(baseUrl);
  } catch {
    return null;
  }
  if (parsedBase.protocol !== 'https:' || parsedBase.username || parsedBase.password) {
    return null;
  }

  const nowMs = params.nowMs ?? Date.now();
  const ttl = Math.min(
    Math.max(Math.floor(params.ttlSeconds ?? LIVE_VIEW_URL_TTL_SECONDS), 30),
    900,
  );
  const expSec = Math.floor(nowMs / 1000) + ttl;
  const canonical = [
    sid,
    orgId,
    actor,
    domain,
    AGENTCORE_REGION,
    AGENTCORE_NETWORK_MODE,
    String(expSec),
  ].join('|');
  const sig = await hmacSha256Hex(secret, canonical);

  const out = new URL(parsedBase.toString());
  out.pathname = `${out.pathname.replace(/\/+$/, '')}/${encodeURIComponent(sid)}/live-view`;
  out.searchParams.set('nonprofit_id', orgId);
  out.searchParams.set('actor_id', actor);
  out.searchParams.set('portal_domain', domain);
  out.searchParams.set('region', AGENTCORE_REGION);
  out.searchParams.set('network', AGENTCORE_NETWORK_MODE);
  out.searchParams.set('exp', String(expSec));
  out.searchParams.set('sig', sig);

  return {
    url: out.toString(),
    expires_at: new Date(expSec * 1000).toISOString(),
  };
}

/** Verifies a signed Live View URL in constant time, enforcing us-west-2 VPC and expiry. */
export async function verifyLiveViewUrl(params: {
  url: string;
  secret: string;
  nowMs?: number;
}): Promise<
  | {
      ok: true;
      session_id: string;
      nonprofit_id: string;
      actor_user_id: string;
      portal_domain: string;
      expires_at: string;
    }
  | { ok: false; error: string }
> {
  const secret = params.secret.trim();
  if (!secret) return { ok: false, error: 'invalid_live_view_url' };
  let parsed: URL;
  try {
    parsed = new URL(params.url);
  } catch {
    return { ok: false, error: 'invalid_live_view_url' };
  }
  if (parsed.protocol !== 'https:') return { ok: false, error: 'invalid_live_view_url' };

  const match = parsed.pathname.match(/\/([^/]+)\/live-view$/);
  const sessionId = match ? decodeURIComponent(match[1]) : '';
  const nonprofitId = parsed.searchParams.get('nonprofit_id') ?? '';
  const actorUserId = parsed.searchParams.get('actor_id') ?? '';
  const portalDomain = normalizePortalDomain(parsed.searchParams.get('portal_domain') ?? '');
  const region = parsed.searchParams.get('region') ?? '';
  const network = parsed.searchParams.get('network') ?? '';
  const expSec = Number.parseInt(parsed.searchParams.get('exp') ?? '', 10);
  const sig = parsed.searchParams.get('sig') ?? '';

  if (region !== AGENTCORE_REGION || network !== AGENTCORE_NETWORK_MODE) {
    return { ok: false, error: 'invalid_live_view_region' };
  }
  if (!sessionId || !nonprofitId || !actorUserId || !portalDomain || !Number.isFinite(expSec)) {
    return { ok: false, error: 'invalid_live_view_url' };
  }
  const nowMs = params.nowMs ?? Date.now();
  if (Math.floor(nowMs / 1000) > expSec) {
    return { ok: false, error: 'live_view_url_expired' };
  }
  const canonical = [
    sessionId,
    nonprofitId,
    actorUserId,
    portalDomain,
    region,
    network,
    String(expSec),
  ].join('|');
  const expected = await hmacSha256Hex(secret, canonical);
  if (!constantTimeEqual(expected, sig)) {
    return { ok: false, error: 'invalid_live_view_signature' };
  }
  return {
    ok: true,
    session_id: sessionId,
    nonprofit_id: nonprofitId,
    actor_user_id: actorUserId,
    portal_domain: portalDomain,
    expires_at: new Date(expSec * 1000).toISOString(),
  };
}
