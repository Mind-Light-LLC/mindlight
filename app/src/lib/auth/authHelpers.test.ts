import { describe, expect, it } from 'vitest';
import { isObfuscatedExistingUserSignUp } from './authHelpers';

describe('isObfuscatedExistingUserSignUp', () => {
  it('detects Supabase existing-user sign up responses with empty identities', () => {
    expect(
      isObfuscatedExistingUserSignUp({
        data: {
          session: null,
          user: {
            id: 'user-123',
            email: 'existing@example.org',
            identities: [],
          },
        },
      }),
    ).toBe(true);
  });

  it('does not flag normal new-user sign up responses', () => {
    expect(
      isObfuscatedExistingUserSignUp({
        data: {
          session: null,
          user: {
            id: 'user-456',
            email: 'new@example.org',
            identities: [{ id: 'identity-1', provider: 'email' }],
          },
        },
      }),
    ).toBe(false);
  });

  it('returns false when no user payload is present', () => {
    expect(isObfuscatedExistingUserSignUp({ data: { session: null, user: null } })).toBe(false);
  });
});
