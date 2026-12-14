import { describe, expect, it, vi, beforeEach } from 'vitest';

// The supabase client is module-level in the auth domain, so it is mocked before import.
const rpc = vi.fn();
vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
    auth: {},
  },
}));
vi.mock('@api/domains/email', () => ({ emailApi: {} }));
vi.mock('@api/client', () => ({ api: { invoke: vi.fn() } }));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));
vi.mock('@lib/auth/authHelpers', () => ({
  isObfuscatedExistingUserSignUp: vi.fn(),
  translateError: (e: unknown) => String(e),
  withRetry: (fn: () => unknown) => fn(),
}));

const { emailDomainForSso, lookupSsoDomainAuth } = await import('@api/domains/auth');

describe('emailDomainForSso', () => {
  it('lowercases and returns the bare domain', () => {
    expect(emailDomainForSso('Person@GoodOrg.ORG')).toBe('goodorg.org');
    expect(emailDomainForSso('a@sub.example.co.uk')).toBe('sub.example.co.uk');
    expect(emailDomainForSso('plus+tag@example.org')).toBe('example.org');
  });

  it('returns null rather than a partial match for malformed input', () => {
    for (const bad of ['', 'no-at-sign', '@example.org', 'user@', 'user@localhost']) {
      expect(emailDomainForSso(bad)).toBeNull();
    }
  });

  it('mirrors the server-side derivation so the two cannot disagree', () => {
    // provisionSsoMember.ts applies the same regex. If one side drifts, a user could be
    // routed to SSO by the client and then refused by the server, or worse.
    expect(emailDomainForSso('weird@thing@example.org')).toBe('example.org');
  });
});

describe('lookupSsoDomainAuth', () => {
  beforeEach(() => rpc.mockReset());

  it('reports availability and requirement from the RPC', async () => {
    rpc.mockResolvedValue({
      data: [{ sso_available: true, sso_required: true, provider_kind: 'microsoft_entra' }],
      error: null,
    });
    await expect(lookupSsoDomainAuth('a@goodorg.org')).resolves.toEqual({
      ssoAvailable: true,
      ssoRequired: true,
      providerKind: 'microsoft_entra',
    });
  });

  it('handles a single-object response as well as an array', async () => {
    rpc.mockResolvedValue({ data: { sso_available: true, sso_required: false }, error: null });
    await expect(lookupSsoDomainAuth('a@goodorg.org')).resolves.toEqual({
      ssoAvailable: true,
      ssoRequired: false,
      providerKind: 'generic_saml',
    });
  });

  it('treats an unconfigured domain as no SSO', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(lookupSsoDomainAuth('a@nowhere.org')).resolves.toEqual({
      ssoAvailable: false,
      ssoRequired: false,
      providerKind: null,
    });
  });

  // The fail-open direction is a deliberate decision, not an oversight, so it is pinned.
  it('fails OPEN to no-SSO when the lookup errors', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    await expect(lookupSsoDomainAuth('a@goodorg.org')).resolves.toEqual({
      ssoAvailable: false,
      ssoRequired: false,
      providerKind: null,
    });
  });

  it('fails OPEN when the response cannot even be destructured', async () => {
    // Reaches the catch branch via a malformed response rather than by making the vi.fn throw.
    // A throw routed through the spy is re-surfaced into the test context by vitest even after
    // the code under test has caught it, so it cannot be asserted on directly. Destructuring
    // `{ data, error }` from null raises inside the try, which is the same catch branch and is
    // also the realistic shape of a mangled or proxied response.
    rpc.mockResolvedValue(null);
    const result = await lookupSsoDomainAuth('a@goodorg.org');
    expect(result).toEqual({ ssoAvailable: false, ssoRequired: false, providerKind: null });
  });

  it('does not call the RPC at all for a malformed address', async () => {
    await lookupSsoDomainAuth('not-an-email');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('sends the lowercased bare domain, never the raw email', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await lookupSsoDomainAuth('Person@GoodOrg.ORG');
    expect(rpc).toHaveBeenCalledWith('sso_domain_lookup', { p_domain: 'goodorg.org' });
  });
});
