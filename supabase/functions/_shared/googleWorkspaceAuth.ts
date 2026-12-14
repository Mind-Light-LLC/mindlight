/**
 * Google Workspace Edge Function authorization helpers.
 */

import { getRequestSupabaseClient, getRequestUser } from './domainRouter.ts';
import { oauthCallbackUri, resolveOAuthOrigin } from './oauthRedirect.ts';

const DEFAULT_REDIRECT_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'https://mindlight.studio',
  'https://www.mindlight.studio',
  'https://aws.mindlight.studio',
];

const MANAGE_GOOGLE_ROLES = [
  'owner',
  'admin',
  'founder',
  'executive_director',
  'development_director',
];

export function getGoogleOAuthRedirectAllowlist(): Set<string> {
  const env = Deno.env.get('GOOGLE_OAUTH_REDIRECT_ORIGINS');
  const extra = (env || '')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  return new Set([...DEFAULT_REDIRECT_ORIGINS, ...extra]);
}

/** Normalize and validate client origin against allowlist (used in OAuth redirect_uri). */
export function assertGoogleOAuthRedirectOrigin(origin: string | undefined): string {
  if (!origin || typeof origin !== 'string') {
    throw new Error('origin is required for Google OAuth redirect');
  }
  const normalized = origin.trim().replace(/\/$/, '');
  if (!getGoogleOAuthRedirectAllowlist().has(normalized)) {
    throw new Error('OAuth redirect origin is not allowed for this deployment');
  }
  return normalized;
}

/** Re-validate an origin stored in OAuth state before token exchange. */
export function assertGoogleOAuthRedirectOriginFromState(stored: string | undefined): string {
  if (!stored || typeof stored !== 'string') {
    throw new Error('Invalid OAuth state: missing redirect origin');
  }
  return assertGoogleOAuthRedirectOrigin(stored);
}

/**
 * The redirect Google must have registered, plus the opener origin for postMessage.
 * www and aws canonicalize to the apex host. Loopback stays loopback.
 */
export function googleOAuthRedirectUri(requestOrigin: string | undefined): {
  redirectUri: string;
  redirectOrigin: string;
  openerOrigin: string;
} {
  const openerOrigin = assertGoogleOAuthRedirectOrigin(requestOrigin);
  const redirectOrigin = resolveOAuthOrigin(openerOrigin);
  return {
    redirectUri: oauthCallbackUri('google', redirectOrigin),
    redirectOrigin,
    openerOrigin,
  };
}

export async function requireAuthenticatedUser(req: Request) {
  try {
    const user = await getRequestUser(req);
    if (!user?.id) {
      throw new Error('Unauthorized: sign in required');
    }
    return user;
  } catch {
    throw new Error('Unauthorized: sign in required');
  }
}

/** Platform admin or org leadership on nonprofit_team may connect Google Workspace. */
export async function assertCanUseGoogleWorkspace(
  req: Request,
  userId: string,
  nonprofitId: string,
): Promise<void> {
  const supabase = getRequestSupabaseClient(req);
  const { data: prof, error: profErr } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle();
  if (!profErr && prof?.role === 'admin') return;

  const { data: row, error } = await supabase
    .from('nonprofit_team')
    .select('role, status')
    .eq('nonprofit_id', nonprofitId)
    .eq('profile_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row || row.status !== 'active') {
    throw new Error('Forbidden: not an active member of this organization');
  }
  if (!MANAGE_GOOGLE_ROLES.includes(row.role)) {
    throw new Error(
      'Forbidden: insufficient role to manage Google Workspace for this organization',
    );
  }
}
