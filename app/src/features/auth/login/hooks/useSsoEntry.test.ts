import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useSsoEntry } from './useSsoEntry';

const setup = (
  probe: unknown,
  handoff: (email: string, options?: { redirectPath?: string }) => Promise<unknown>,
) => {
  const lookupSsoDomain = vi.fn().mockImplementation(async () => probe);
  const signInWithSso = vi.fn().mockImplementation(handoff);
  const { result } = renderHook(() =>
    useSsoEntry({
      lookupSsoDomain: lookupSsoDomain as never,
      signInWithSso: signInWithSso as never,
    }),
  );
  return { resolveSsoEntry: result.current.resolveSsoEntry, lookupSsoDomain, signInWithSso };
};

const ok = async () => ({ error: null });

describe('useSsoEntry', () => {
  it('leaves an ordinary domain to the email-code path', async () => {
    const { resolveSsoEntry, signInWithSso } = setup(
      { ssoAvailable: false, ssoRequired: false },
      ok,
    );
    await expect(resolveSsoEntry('someone@gmail.com')).resolves.toEqual({ handled: false });
    expect(signInWithSso).not.toHaveBeenCalled();
  });

  it('hands off to the identity provider when the domain has one', async () => {
    const { resolveSsoEntry, signInWithSso } = setup(
      { ssoAvailable: true, ssoRequired: false },
      ok,
    );
    await expect(
      resolveSsoEntry('person@goodorg.org', { redirectPath: '/dashboard' }),
    ).resolves.toEqual({ handled: true });
    expect(signInWithSso).toHaveBeenCalledWith('person@goodorg.org', {
      redirectPath: '/dashboard',
    });
  });

  it('does NOT fall back to an email code when the domain requires SSO and the handoff fails', async () => {
    // The bypass this guards: a client that quietly sends a sign-in code here would
    // walk a require_sso org straight past the control, using our own UI to do it.
    const { resolveSsoEntry } = setup({ ssoAvailable: true, ssoRequired: true }, async () => ({
      error: { message: 'idp unreachable' },
      friendlyError: 'Your provider is unavailable.',
    }));
    await expect(resolveSsoEntry('person@goodorg.org')).resolves.toEqual({
      handled: true,
      error: 'Your provider is unavailable.',
    });
  });

  it('holds the same line when the handoff throws rather than returning an error', async () => {
    const { resolveSsoEntry } = setup({ ssoAvailable: true, ssoRequired: true }, async () => {
      throw new Error('network down');
    });
    const decision = await resolveSsoEntry('person@goodorg.org');
    expect(decision.handled).toBe(true);
    expect(decision.error).toBe('network down');
  });

  it('falls back to the email code when SSO is available but optional', async () => {
    // Optional SSO is a convenience, not a control. An org that has not chosen to
    // require it keeps every other way in, so a broken IdP must not lock them out.
    const { resolveSsoEntry } = setup({ ssoAvailable: true, ssoRequired: false }, async () => ({
      error: { message: 'idp unreachable' },
    }));
    await expect(resolveSsoEntry('person@goodorg.org')).resolves.toEqual({ handled: false });
  });

  it('degrades to the email code when the probe itself throws', async () => {
    // Matches lookupSsoDomainAuth's own fail-open posture. The alternative turns a
    // transient RPC blip into a total sign-in outage for every user of a product
    // whose SSO is not configured, which is all of them today.
    const lookupSsoDomain = vi.fn().mockRejectedValue(new Error('rpc down'));
    const signInWithSso = vi.fn();
    const { result } = renderHook(() =>
      useSsoEntry({
        lookupSsoDomain: lookupSsoDomain as never,
        signInWithSso: signInWithSso as never,
      }),
    );
    await expect(result.current.resolveSsoEntry('person@goodorg.org')).resolves.toEqual({
      handled: false,
    });
    expect(signInWithSso).not.toHaveBeenCalled();
  });

  describe('the CTA hint', () => {
    const hintHook = (probe: unknown) => {
      const lookupSsoDomain = vi.fn().mockImplementation(async () => probe);
      const rendered = renderHook(() =>
        useSsoEntry({ lookupSsoDomain: lookupSsoDomain as never, signInWithSso: vi.fn() as never }),
      );
      return { rendered, lookupSsoDomain };
    };

    it('offers SSO for the address it actually probed', async () => {
      const { rendered, lookupSsoDomain } = hintHook({
        ssoAvailable: true,
        ssoRequired: false,
        providerKind: 'google_workspace',
      });
      await act(async () => {
        await rendered.result.current.probeSsoDomain('  Person@GoodOrg.ORG ');
      });
      expect(lookupSsoDomain).toHaveBeenCalledWith('person@goodorg.org');
      expect(rendered.result.current.ssoOfferedFor('person@goodorg.org')).toBe(true);
      expect(rendered.result.current.ssoHintFor('person@goodorg.org')).toEqual({
        ssoAvailable: true,
        ssoRequired: false,
        providerKind: 'google_workspace',
      });
    });

    it('does not carry the hint over to a different address', async () => {
      // The bug this shape prevents: probe an SSO domain, edit the field to a
      // personal address, and the button still promises the organisation door.
      const { rendered } = hintHook({ ssoAvailable: true, ssoRequired: false });
      await act(async () => {
        await rendered.result.current.probeSsoDomain('person@goodorg.org');
      });
      expect(rendered.result.current.ssoOfferedFor('person@gmail.com')).toBe(false);
    });

    it('leaves the label alone when the probe fails', async () => {
      const lookupSsoDomain = vi.fn().mockRejectedValue(new Error('rpc down'));
      const { result } = renderHook(() =>
        useSsoEntry({ lookupSsoDomain: lookupSsoDomain as never, signInWithSso: vi.fn() as never }),
      );
      await act(async () => {
        await result.current.probeSsoDomain('person@goodorg.org');
      });
      expect(result.current.ssoOfferedFor('person@goodorg.org')).toBe(false);
    });

    it('does not probe an empty field', async () => {
      const { rendered, lookupSsoDomain } = hintHook({ ssoAvailable: true, ssoRequired: false });
      await act(async () => {
        await rendered.result.current.probeSsoDomain('   ');
      });
      expect(lookupSsoDomain).not.toHaveBeenCalled();
    });
  });

  it('treats a malformed probe response as no SSO', async () => {
    const { resolveSsoEntry, signInWithSso } = setup(null, ok);
    await expect(resolveSsoEntry('person@goodorg.org')).resolves.toEqual({ handled: false });
    expect(signInWithSso).not.toHaveBeenCalled();
  });
});
