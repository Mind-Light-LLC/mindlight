/**
 * Resolves Phil API callers: Supabase user JWT, or org API key (hashed in DB).
 */
import type { SupabaseClient, User } from 'npm:@supabase/supabase-js@2.39.3';
import { getRequestUser } from './domainRouter.ts';

const KEY_PREFIX = 'mlk_phil_';

/** The scope an outside agent's key must carry to reach the `mcp` server. */
export const MCP_READ_SCOPE = 'mcp:read';

/** The scope that lets an outside agent stage a write for a person to approve. */
export const MCP_STAGE_SCOPE = 'mcp:stage';

/**
 * The lowest operator role allowed to mint a key with these scopes. Any `mcp:`
 * scope opens the organization's record to an outside agent, which the
 * 2026-10-06 decision reserves for an owner or admin; every other scope keeps
 * the approver floor it always had.
 */
export function minimumRoleToMintScopes(scopes: readonly string[]): 'approver' | 'admin' {
  return scopes.some((scope) => scope.startsWith('mcp:')) ? 'admin' : 'approver';
}

export type PhilJwtCaller = {
  kind: 'jwt';
  user: User;
};

export type PhilApiKeyCaller = {
  kind: 'api_key';
  keyRowId: string;
  nonprofitId: string;
  scopes: string[];
  /** The profile that minted the key, or null when that person was deleted. */
  createdBy: string | null;
};

export type PhilResolvedCaller = PhilJwtCaller | PhilApiKeyCaller;

async function sha256Hex(secret: string): Promise<string> {
  const data = new TextEncoder().encode(secret);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function extractBearer(req: Request): string | null {
  const raw = (req.headers.get('Authorization') || '').trim();
  if (!raw) return null;
  return raw.replace(/^Bearer\s+/i, '').trim() || null;
}

/**
 * Look up org API key by raw secret (timing-safe compare via hash lookup only).
 */
export async function resolvePhilApiKey(
  supabase: SupabaseClient,
  rawKey: string,
): Promise<PhilApiKeyCaller | null> {
  if (!rawKey.startsWith(KEY_PREFIX) || rawKey.length < 24) {
    return null;
  }
  const keyHash = await sha256Hex(rawKey);
  const { data, error } = await supabase
    .from('nonprofit_phil_api_keys')
    .select('id, nonprofit_id, scopes, revoked_at, created_by')
    .eq('key_hash', keyHash)
    .maybeSingle();

  if (error || !data || data.revoked_at) {
    return null;
  }

  const scopes = Array.isArray(data.scopes) ? (data.scopes as string[]) : ['context:read'];

  return {
    kind: 'api_key',
    keyRowId: data.id as string,
    nonprofitId: data.nonprofit_id as string,
    scopes,
    createdBy: typeof data.created_by === 'string' ? data.created_by : null,
  };
}

export async function touchApiKeyLastUsed(
  supabase: SupabaseClient,
  keyRowId: string,
): Promise<void> {
  await supabase
    .from('nonprofit_phil_api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', keyRowId);
}

export function generatePhilApiKeyRaw(): { raw: string; prefix: string; hash: Promise<string> } {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const raw = `${KEY_PREFIX}${hex}`;
  const prefix = raw.slice(0, 12);
  return { raw, prefix, hash: sha256Hex(raw) };
}

export function hasApiKeyScope(scopes: string[], required: string): boolean {
  return scopes.includes(required);
}

/**
 * Return JWT user, or null; API keys are not users — use resolvePhilCaller.
 */
export async function getRequestUserOrNullFromPhil(req: Request) {
  return getRequestUser(req);
}

/**
 * If Bearer is a Phil API key, resolve it; else if JWT, return { kind: 'jwt', user }.
 */
export async function resolvePhilCaller(
  req: Request,
  serviceSupabase: SupabaseClient,
): Promise<PhilResolvedCaller | null> {
  const token = extractBearer(req);
  if (!token) return null;

  if (token.startsWith(KEY_PREFIX)) {
    return resolvePhilApiKey(serviceSupabase, token);
  }

  const user = await getRequestUser(req);
  if (user) {
    return { kind: 'jwt', user };
  }
  return null;
}
