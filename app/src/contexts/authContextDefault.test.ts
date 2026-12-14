import { describe, expect, it } from 'vitest';
import { AUTH_CONTEXT_DEFAULT } from './authContextDefault';

describe('AUTH_CONTEXT_DEFAULT', () => {
  it('exposes canonical unprivileged donor defaults without legacy role aliases', () => {
    expect(AUTH_CONTEXT_DEFAULT.authProviderActive).toBe(false);
    expect(AUTH_CONTEXT_DEFAULT.user).toBeNull();
    expect(AUTH_CONTEXT_DEFAULT.loading).toBe(true);
    expect(AUTH_CONTEXT_DEFAULT.userType).toBe('donor');
    expect(AUTH_CONTEXT_DEFAULT.isDonor).toBe(true);
    expect(AUTH_CONTEXT_DEFAULT.isNonprofitAdmin).toBe(false);
    expect(AUTH_CONTEXT_DEFAULT.isAdmin).toBe(false);
    expect(AUTH_CONTEXT_DEFAULT.isPlatformAdmin).toBe(false);
    expect(AUTH_CONTEXT_DEFAULT.isVolunteer).toBe(false);
    expect('userRole' in AUTH_CONTEXT_DEFAULT).toBe(false);
    expect('isCommunityUser' in AUTH_CONTEXT_DEFAULT).toBe(false);
  });

  it('degrades read-only helpers safely outside AuthProvider', async () => {
    const lookupSsoDomain = AUTH_CONTEXT_DEFAULT.lookupSsoDomain as () => Promise<unknown>;
    const verifyOtp = AUTH_CONTEXT_DEFAULT.verifyOtp as () => Promise<{
      data: unknown;
      error: Error;
    }>;
    const signOut = AUTH_CONTEXT_DEFAULT.signOut as () => Promise<{ error: null }>;
    const clearAuthError = AUTH_CONTEXT_DEFAULT.clearAuthError as () => void;

    await expect(lookupSsoDomain()).resolves.toEqual({
      ssoAvailable: false,
      ssoRequired: false,
      providerKind: null,
    });
    const otpResult = await verifyOtp();
    expect(otpResult.data).toBeNull();
    expect(otpResult.error).toBeInstanceOf(Error);
    await expect(signOut()).resolves.toEqual({ error: null });
    expect(() => clearAuthError()).not.toThrow();
  });

  it('throws a clear error when auth or MFA mutations are called outside AuthProvider', async () => {
    const throwingMethods = [
      'signInWithOtp',
      'signInWithGoogleOAuth',
      'signInWithSso',
      'signIn',
      'signUp',
      'resetPassword',
      'enrollMfa',
      'verifyMfa',
      'listMfaFactors',
      'unenrollMfa',
      'getAalLevel',
    ] as const;

    for (const key of throwingMethods) {
      const fn = AUTH_CONTEXT_DEFAULT[key] as () => Promise<unknown>;
      await expect(fn()).rejects.toThrow('Authentication is not ready');
    }
  });
});
