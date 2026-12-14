import { describe, expect, it } from 'vitest';
import {
  enterpriseIdentityConnectionState,
  enterpriseIdentityCta,
  enterpriseIdentityExpectation,
  isEnterpriseIdentityProvider,
} from './enterpriseIdentity';

describe('enterprise identity presentation', () => {
  it.each([
    ['microsoft_entra', 'Continue with Microsoft'],
    ['google_workspace', 'Continue with Google Workspace'],
    ['okta', 'Continue with Okta'],
    ['generic_saml', 'Continue with your organization'],
  ] as const)('names the resolved provider %s', (provider, expected) => {
    expect(enterpriseIdentityCta(provider)).toBe(expected);
  });

  it('distinguishes enforced from optional organization sign-in', () => {
    expect(enterpriseIdentityExpectation('microsoft_entra', true)).toBe(
      'Microsoft manages sign-in for this email.',
    );
    expect(enterpriseIdentityExpectation('google_workspace', false)).toBe(
      'Google Workspace sign-in is available for this email.',
    );
  });

  it('rejects provider values outside the closed model', () => {
    expect(isEnterpriseIdentityProvider('okta')).toBe(true);
    expect(isEnterpriseIdentityProvider('google')).toBe(false);
    expect(isEnterpriseIdentityProvider(null)).toBe(false);
  });

  it.each([
    [
      { verifiedAt: null, providerId: null, requireSso: false, deletedAt: null },
      'domain_verification_pending',
    ],
    [
      { verifiedAt: '2026-09-07', providerId: null, requireSso: false, deletedAt: null },
      'provider_registration_pending',
    ],
    [
      { verifiedAt: '2026-09-07', providerId: 'provider-1', requireSso: false, deletedAt: null },
      'ready',
    ],
    [
      { verifiedAt: '2026-09-07', providerId: 'provider-1', requireSso: true, deletedAt: null },
      'enforced',
    ],
    [
      {
        verifiedAt: '2026-09-07',
        providerId: 'provider-1',
        requireSso: true,
        deletedAt: '2026-09-08',
      },
      'revoked',
    ],
  ] as const)(
    'derives connection state without a drift-prone status column',
    (connection, expected) => {
      expect(enterpriseIdentityConnectionState(connection)).toBe(expected);
    },
  );
});
