/**
 * Enterprise SSO half of the auth domain.
 *
 * Split out of auth.ts on 2026-08-04. The SSO work added 143 lines to a file
 * that was already at the modularity warn band, which pushed it over and made
 * the repo-wide lint ratchet red, blocking the batch from landing. The seam was
 * already there in the source: everything below the `Enterprise SSO` divider
 * depended on nothing above it except the shared supabase client.
 *
 * Still under src/api, so this remains a sanctioned place to import
 * `@lib/supabaseClient` for identity (Rule 4). auth.ts re-exports every symbol,
 * so no caller had to change.
 */
import { supabase } from '@lib/supabaseClient';
import { api } from '@api/client';
import { translateError } from '@lib/auth/authHelpers';
import {
  isEnterpriseIdentityProvider,
  type EnterpriseIdentityProvider,
} from '@lib/auth/enterpriseIdentity';
import type { AuthActionDeps } from './auth';
// ── Enterprise SSO ───────────────────────────────────────────────────────────
//
// SAML is identity-provider agnostic by design: Okta, Entra ID (Azure AD), Google
// Workspace, OneLogin and Ping all speak SAML 2.0, so nothing below names a vendor.
// Which IdP an organisation runs is their configuration, not our code path.
//
// MFA is deliberately NOT re-implemented here. When an org logs in through their own
// IdP, their MFA policy governs, and that is the stronger arrangement: their Okta or
// Entra rules (hardware keys, device trust, conditional access) apply to our app for
// free, and revoking someone there revokes them here. Our own TOTP (src/lib/auth/mfaApi.ts)
// remains the path for organisations without an IdP.

export interface SsoDomainStatus {
  /** A verified domain with a registered identity provider. Only then can SSO be attempted. */
  ssoAvailable: boolean;
  /** Password login must be refused for this domain. Only ever true when verified. */
  ssoRequired: boolean;
  /** Safe provider classification for the login label. Null means no ready SSO route. */
  providerKind: EnterpriseIdentityProvider | null;
}

const NO_SSO: SsoDomainStatus = {
  ssoAvailable: false,
  ssoRequired: false,
  providerKind: null,
};

/** Bare lowercased domain from an email address, or null if it is not one. */
export const emailDomainForSso = (email: string): string | null => {
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return null;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain)
    ? domain
    : null;
};

/**
 * Pre-authentication probe: does this email's domain use SSO, and is it mandatory?
 *
 * Runs before anyone is signed in, so it calls the intentionally-public
 * `sso_domain_lookup` RPC, which returns two booleans and never an org id or token.
 *
 * Fails OPEN to "no SSO" on any error. That direction is deliberate: a lookup outage
 * must degrade to the normal password form rather than locking every user out of a
 * product whose SSO is not configured. The reverse default would turn a transient
 * network blip into a total sign-in outage. Enforcement of `require_sso` therefore
 * cannot live here alone; the server-side session check is what actually binds.
 */
export const lookupSsoDomainAuth = async (email: string): Promise<SsoDomainStatus> => {
  if (!supabase) return NO_SSO;
  const domain = emailDomainForSso(email);
  if (!domain) return NO_SSO;

  try {
    const { data, error } = await supabase.rpc('sso_domain_lookup', { p_domain: domain });
    if (error) return NO_SSO;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return NO_SSO;
    const result = row as Record<string, unknown>;
    const ssoAvailable = Boolean(result.sso_available);
    const providerKind = isEnterpriseIdentityProvider(result.provider_kind)
      ? result.provider_kind
      : null;
    return {
      ssoAvailable,
      ssoRequired: ssoAvailable && Boolean(result.sso_required),
      providerKind: ssoAvailable ? providerKind || 'generic_saml' : null,
    };
  } catch {
    return NO_SSO;
  }
};

/**
 * Hand off to the organisation's identity provider.
 *
 * Supabase resolves the domain to its registered IdP and returns a redirect URL; the
 * browser then leaves our origin entirely. On return, the session lands through the
 * normal auth callback and the caller invokes `sso-provision` to bind org membership.
 */
export const signInWithSsoAuth = async (
  email: string,
  options: { redirectPath?: string } | undefined,
  { setAuthError }: AuthActionDeps,
) => {
  if (!supabase) throw new Error('Authentication is not configured');
  setAuthError(null);

  const domain = emailDomainForSso(email);
  if (!domain) {
    const friendlyError = 'Enter your work email address to sign in with your organisation.';
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }

  const path = options?.redirectPath ?? '/map';
  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/sso/callback?next=${encodeURIComponent(path)}`
      : '/auth/sso/callback';

  try {
    const result = await supabase.auth.signInWithSSO({ domain, options: { redirectTo } });

    if (result.error) {
      const friendlyError = translateError(result.error);
      setAuthError(friendlyError);
      return { ...result, friendlyError };
    }

    // signInWithSSO does not navigate on its own; it returns the IdP URL to visit.
    if (result.data?.url && typeof window !== 'undefined') {
      window.location.assign(result.data.url);
    }
    return result;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }
};

/**
 * Bind the freshly authenticated SSO user to their organisation.
 *
 * Server-side and non-negotiable: the nonprofit_team INSERT policy refuses when
 * target_profile_id = auth.uid(), so the browser cannot create this row even if it
 * tried. The edge function derives the org from the verified session email's domain
 * and accepts no body.
 */
export const provisionSsoMembershipAuth = async (): Promise<{
  status: string;
  nonprofitId?: string;
  role?: string;
} | null> => {
  try {
    const { data, error } = await api.invoke('sso-provision', {});
    if (error || !data) return null;
    const body = data as { status?: string; nonprofitId?: string; role?: string };
    // A 403 from the handler (a session that was not established via SSO) arrives here as a
    // body carrying `reason` and no membership. Treated the same as any other failure: the
    // user stays signed in, simply without org membership.
    if (!body.status) return null;
    return { status: body.status, nonprofitId: body.nonprofitId, role: body.role };
  } catch {
    // A provisioning failure must not strand a user who is genuinely signed in. They
    // land without org membership and the workspace shows its normal no-org state.
    return null;
  }
};
