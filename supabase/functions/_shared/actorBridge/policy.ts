/**
 * Environment feature flags, AWS BAA URL allowlisting, and canonical payload
 * hashing for `actorBridge`.
 * No `any`, no em dashes.
 */

import {
  ActorBridgeError,
  PHIL_ACTORS_ALLOW_LOCALHOST_ENV,
  PHIL_ACTORS_RUNTIME_ENABLED_ENV,
} from './types.ts';

export function readEnvSafe(key: string): string | undefined {
  try {
    return Deno.env.get(key);
  } catch {
    return undefined;
  }
}

export function isTruthyEnvFlag(raw: string | undefined): boolean {
  const normalized = raw?.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'on';
}

export function isActorRuntimeEnabled(
  readEnv: (key: string) => string | undefined = readEnvSafe,
): boolean {
  return isTruthyEnvFlag(readEnv(PHIL_ACTORS_RUNTIME_ENABLED_ENV));
}

export function isLocalDevEnvironment(
  readEnv: (key: string) => string | undefined = readEnvSafe,
): boolean {
  const envName = readEnv('ENVIRONMENT')?.trim().toLowerCase();
  if (envName === 'production' || envName === 'prod' || envName === 'staging') {
    return false;
  }
  if (isTruthyEnvFlag(readEnv(PHIL_ACTORS_ALLOW_LOCALHOST_ENV))) return true;
  if (envName === 'local' || envName === 'development' || envName === 'dev') return true;
  const supaUrl = readEnv('SUPABASE_URL')?.trim();
  if (!supaUrl) return false;
  try {
    const host = new URL(supaUrl).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

function isAwsBaaAllowedHost(host: string): boolean {
  if (host === 'mindlight.studio') return true;
  if (host.endsWith('.mindlight.studio') && host.length > '.mindlight.studio'.length) return true;
  if (host.endsWith('.mindlight.internal') && host.length > '.mindlight.internal'.length) {
    return true;
  }
  if (host.endsWith('.amazonaws.com') && host.length > '.amazonaws.com'.length) return true;
  return false;
}

function isLoopbackHost(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1';
}

/**
 * Validates `PHIL_ACTORS_BASE_URL` against the AWS BAA allowlist
 * (`*.mindlight.internal`, `*.mindlight.studio`, `*.amazonaws.com` over HTTPS,
 * or `localhost` / `127.0.0.1` in local dev only).
 */
export function validateActorBaseUrl(
  rawUrl: string,
  options: { allowLocalDev?: boolean } = {},
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new ActorBridgeError('missing_config', 'PHIL_ACTORS_BASE_URL is empty');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ActorBridgeError('missing_config', 'PHIL_ACTORS_BASE_URL is not a valid URL');
  }
  if (parsed.username || parsed.password) {
    throw new ActorBridgeError(
      'non_baa_host',
      'PHIL_ACTORS_BASE_URL must not embed URL credentials',
    );
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (isLoopbackHost(host)) {
    if (options.allowLocalDev !== true) {
      throw new ActorBridgeError(
        'non_baa_host',
        `refusing loopback actor host outside local development: ${host}`,
      );
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ActorBridgeError('non_baa_host', 'actor base URL must use http or https');
    }
  } else if (isAwsBaaAllowedHost(host)) {
    if (parsed.protocol !== 'https:') {
      throw new ActorBridgeError(
        'non_baa_host',
        `actor base URL on BAA host ${host} must use https`,
      );
    }
  } else {
    throw new ActorBridgeError('non_baa_host', `refusing non-BAA actor host: ${host}`);
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${normalizedPath}`;
}

function canonicalizeJson(value: unknown): unknown {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map(canonicalizeJson);
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, inner]) => inner !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, inner]) => [key, canonicalizeJson(inner)] as const);
    return Object.fromEntries(entries);
  }
  return value;
}

/** Computes canonical SHA-256 hex matching `StandingTaskActor` `computePayloadSha256`. */
export async function computeActorPayloadSha256(payload: unknown): Promise<string> {
  const canonical = JSON.stringify(canonicalizeJson(payload));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
