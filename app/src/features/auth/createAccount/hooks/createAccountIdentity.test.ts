import { describe, expect, it, vi } from 'vitest';
import { isExistingUserSignUpError, resolveClaimantIdentity } from './createAccountIdentity';

describe('createAccountIdentity', () => {
  it('detects the "already registered" Supabase error message variants', () => {
    expect(isExistingUserSignUpError(new Error('User already registered'))).toBe(true);
    expect(isExistingUserSignUpError(new Error('This email has already been registered'))).toBe(
      true,
    );
    expect(isExistingUserSignUpError(new Error('Network error'))).toBe(false);
    expect(isExistingUserSignUpError(null)).toBe(false);
  });

  it('returns "created" when signUp succeeds with a session', async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-new' }, session: { access_token: 'abc' } },
      error: null,
    });
    const signIn = vi.fn();

    const result = await resolveClaimantIdentity({
      email: 'new@example.com',
      password: 'Passw0rd!secret',
      signupMetadata: {},
      signUp,
      signIn,
    });

    expect(result.kind).toBe('created');
    if (result.kind === 'created') {
      expect(result.claimantId).toBe('user-new');
      expect(result.hasSession).toBe(true);
      expect(result.accessToken).toBe('abc');
    }
    expect(signIn).not.toHaveBeenCalled();
  });

  it('treats a session with a blank access_token as unauthenticated', async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-blank' }, session: { access_token: '' } },
      error: null,
    });
    const result = await resolveClaimantIdentity({
      email: 'blank@example.com',
      password: 'Passw0rd!secret',
      signupMetadata: {},
      signUp,
      signIn: vi.fn(),
    });
    expect(result.kind).toBe('verify_email');
  });

  it('routes to verify_email when Supabase has no session (email confirmation)', async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-pending' }, session: null },
      error: null,
    });

    const result = await resolveClaimantIdentity({
      email: 'pending@example.com',
      password: 'Passw0rd!secret',
      signupMetadata: {},
      signUp,
      signIn: vi.fn(),
    });

    expect(result.kind).toBe('verify_email');
    if (result.kind === 'verify_email') expect(result.claimantId).toBe('user-pending');
  });

  it('falls back to signIn when the email is already registered (success)', async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: null,
      error: new Error('User already registered'),
      friendlyError: 'This email already has a Mind Light account.',
    });
    const signIn = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-whitney' }, session: { access_token: 'abc' } },
      error: null,
    });

    const result = await resolveClaimantIdentity({
      email: 'whitneyv@gostars.org',
      password: 'CorrectHorseBatteryStaple1!',
      signupMetadata: {},
      signUp,
      signIn,
    });

    expect(signIn).toHaveBeenCalledWith('whitneyv@gostars.org', 'CorrectHorseBatteryStaple1!');
    expect(result.kind).toBe('signed_in');
    if (result.kind === 'signed_in') {
      expect(result.claimantId).toBe('user-whitney');
      expect(result.existingAccount).toBe(true);
      expect(result.accessToken).toBe('abc');
    }
  });

  it('returns needs_password when the existing account rejects the provided password', async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: null,
      error: new Error('User already registered'),
    });
    const signIn = vi.fn().mockResolvedValue({
      data: null,
      error: new Error('Invalid login credentials'),
      friendlyError: 'The password you entered is incorrect.',
    });

    const result = await resolveClaimantIdentity({
      email: 'whitneyv@gostars.org',
      password: 'wrong-password',
      signupMetadata: {},
      signUp,
      signIn,
    });

    expect(result.kind).toBe('needs_password');
    if (result.kind === 'needs_password') {
      expect(result.message).toMatch(/incorrect|existing password/i);
    }
  });

  it('surfaces unrelated signUp errors as "error"', async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: null,
      error: new Error('Network error'),
      friendlyError: 'Check your connection and try again.',
    });

    const result = await resolveClaimantIdentity({
      email: 'new@example.com',
      password: 'Passw0rd!secret',
      signupMetadata: {},
      signUp,
      signIn: vi.fn(),
    });

    expect(result.kind).toBe('error');
    if (result.kind === 'error') expect(result.message).toContain('connection');
  });
});
