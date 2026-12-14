/**
 * Just-in-time provisioning of an SSO user into the organisation that owns their email domain.
 *
 * Why this runs server-side under the service role, and not in the browser after login:
 *
 *   can_manage_nonprofit_team_member, which is the WITH CHECK on nonprofit_team INSERT, contains
 *   `if target_profile_id = auth.uid() then return false`. A user cannot insert their own team
 *   row. That is a deliberate anti-self-elevation property and it means client-side JIT is not
 *   merely inadvisable, it is impossible. Verified against the live database on 2026-08-04; see
 *   .claude/plans/2026-08-04-enterprise-sso/security-attestation.md finding F1.
 *
 * The three rules that make service-role use here safe:
 *
 *   1. The email comes from the VERIFIED session user, never from the request body. A
 *      body-supplied email would let anyone claim any domain.
 *   2. The organisation is DERIVED from that email's domain via a verified org_sso_domains row.
 *      No caller can name the org it wants to join.
 *   3. The authentication must actually have been SSO. See assertSsoAuthenticated below for why
 *      this one is load-bearing rather than cosmetic.
 */

export type SsoIdentityCheck = {
  ok: boolean;
  reason?: string;
};

type SupabaseUserLike = {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  identities?: Array<{ provider?: string | null }> | null;
};

/**
 * Confirm the session in hand was established through SSO, not a password or a magic link.
 *
 * Without this check the feature is a privilege-escalation path rather than a convenience:
 * an organisation configures SSO for example.org, and anyone who can receive mail at
 * example.org signs up with a password and is auto-provisioned into that organisation. The
 * domain proves who runs the mail server; only the SSO assertion proves the identity provider
 * vouched for THIS user.
 *
 * Supabase reports SAML sessions with a provider of `sso` or `sso:<provider-uuid>`, on
 * app_metadata.provider, app_metadata.providers[], and on the identities array. All three are
 * checked because which one is populated varies by GoTrue version, and a check that silently
 * matches nothing would fail open.
 */
export function assertSsoAuthenticated(user: SupabaseUserLike): SsoIdentityCheck {
  const isSso = (value: unknown): boolean =>
    typeof value === 'string' && (value === 'sso' || value.startsWith('sso:'));

  const meta = user.app_metadata ?? {};
  const providers = Array.isArray(meta.providers) ? meta.providers : [];
  const identityProviders = (user.identities ?? []).map((i) => i?.provider);

  const matched = isSso(meta.provider) || providers.some(isSso) || identityProviders.some(isSso);

  if (!matched) {
    return {
      ok: false,
      reason:
        'session was not established via SSO; domain ownership alone does not authorise joining an organisation',
    };
  }
  return { ok: true };
}

/** Bare lowercased domain from an email address, or null if it is not one. */
export function emailDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return null;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  // Mirrors the org_sso_domains_domain_format CHECK so a value that could never match a row
  // does not become a pointless query.
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain)) {
    return null;
  }
  return domain;
}

export type ProvisionOutcome =
  | { status: 'provisioned'; nonprofitId: string; role: string }
  | { status: 'activated'; nonprofitId: string; role: string }
  | { status: 'already_member'; nonprofitId: string; role: string }
  | { status: 'no_sso_domain' }
  | { status: 'rejected'; reason: string; nonprofitId?: string; role?: string };

/**
 * @param service a service-role Supabase client. RLS is bypassed deliberately; see the header.
 * @param user    the VERIFIED session user, as returned by getRequestUser.
 */
export async function provisionSsoMember(
  service: {
    from: (table: string) => any;
  },
  user: SupabaseUserLike,
): Promise<ProvisionOutcome> {
  const ssoCheck = assertSsoAuthenticated(user);
  if (!ssoCheck.ok) return { status: 'rejected', reason: ssoCheck.reason! };

  const domain = emailDomain(user.email);
  if (!domain) return { status: 'rejected', reason: 'session user has no usable email domain' };

  // Only a live, DNS-verified domain with a registered identity provider can provision anyone.
  //   deleted_at    a revoked domain must stop authorising immediately
  //   verified_at   guards against an org claiming a domain it does not control
  //   sso_provider_id guards against provisioning before an IdP exists to have authenticated against
  const { data: ssoDomain, error: lookupError } = await service
    .from('org_sso_domains')
    .select('nonprofit_id, default_role, verified_at, sso_provider_id')
    .eq('domain', domain)
    .is('deleted_at', null)
    .not('verified_at', 'is', null)
    .not('sso_provider_id', 'is', null)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (!ssoDomain) return { status: 'no_sso_domain' };

  const nonprofitId = ssoDomain.nonprofit_id as string;

  // Idempotency, and the reason it matters beyond avoiding duplicate rows: an existing member
  // who happens to be an executive_director must not be reset to the JIT default role every
  // time they log in. Re-provisioning is a demotion if it is not a no-op.
  const { data: existing, error: existingError } = await service
    .from('nonprofit_team')
    .select('id, role, status')
    .eq('nonprofit_id', nonprofitId)
    .eq('profile_id', user.id)
    .maybeSingle();

  if (existingError) throw existingError;

  if (existing) {
    // An admin decision — the deactivation toggle in the workspace UI, or the
    // remove_nonprofit_team_member RPC — leaves the row at 'inactive'. Logging in
    // through the IdP is NOT an admin decision, so it must never undo one. The
    // removal flow and the deactivation flow write the identical 'inactive' state
    // (nonprofit_team_status_check admits only 'pending' | 'active' | 'inactive'),
    // so reactivating "anyone previously deactivated" silently resurrects members an
    // admin deliberately offboarded: full org access restored, zero audit trace.
    // Refuse, write nothing. Carrying nonprofitId/role lets the audit wrapper record
    // the refused attempt, so the security story stays recoverable from the log.
    if (existing.status === 'inactive') {
      return {
        status: 'rejected',
        reason: 'membership was deactivated by an organization admin',
        nonprofitId,
        role: existing.role as string,
      };
    }
    // A pending row is an invitation the org already stood behind, and a verified
    // SSO domain is the org's own standing approval for its IdP's users. Promote it
    // to active, but never touch the role a human set (re-provisioning is a demotion
    // if it is not a no-op). Reported as 'activated', not 'already_member', so the
    // audit wrapper can log the state change without auditing routine no-op logins.
    if (existing.status !== 'active') {
      const { error: activateError } = await service
        .from('nonprofit_team')
        .update({ status: 'active' })
        .eq('id', existing.id);
      if (activateError) throw activateError;
      return { status: 'activated', nonprofitId, role: existing.role as string };
    }
    return { status: 'already_member', nonprofitId, role: existing.role as string };
  }

  const role = (ssoDomain.default_role as string) || 'staff';

  const { error: insertError } = await service.from('nonprofit_team').insert({
    nonprofit_id: nonprofitId,
    profile_id: user.id,
    role,
    status: 'active',
    joined_at: new Date().toISOString(),
    // A JIT-provisioned member is not a public-facing team-page entry by default. The public
    // team RLS policy exposes rows where is_public = true, so defaulting this to true would
    // publish every SSO login to the org's public profile.
    is_public: false,
  });
  if (insertError) throw insertError;

  return { status: 'provisioned', nonprofitId, role };
}
