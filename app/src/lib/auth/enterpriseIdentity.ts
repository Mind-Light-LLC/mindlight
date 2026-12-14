export const ENTERPRISE_IDENTITY_PROVIDERS = [
  'microsoft_entra',
  'google_workspace',
  'okta',
  'generic_saml',
] as const;

export type EnterpriseIdentityProvider = (typeof ENTERPRISE_IDENTITY_PROVIDERS)[number];

export type EnterpriseIdentityConnectionState =
  | 'domain_verification_pending'
  | 'provider_registration_pending'
  | 'ready'
  | 'enforced'
  | 'revoked';

const providerSet = new Set<string>(ENTERPRISE_IDENTITY_PROVIDERS);

export const isEnterpriseIdentityProvider = (value: unknown): value is EnterpriseIdentityProvider =>
  typeof value === 'string' && providerSet.has(value);

const PROVIDER_LABELS: Record<EnterpriseIdentityProvider, string> = {
  microsoft_entra: 'Microsoft',
  google_workspace: 'Google Workspace',
  okta: 'Okta',
  generic_saml: 'your organization',
};

export const enterpriseIdentityProviderLabel = (provider: EnterpriseIdentityProvider): string =>
  PROVIDER_LABELS[provider];

export const enterpriseIdentityCta = (provider: EnterpriseIdentityProvider): string =>
  `Continue with ${enterpriseIdentityProviderLabel(provider)}`;

export const enterpriseIdentityExpectation = (
  provider: EnterpriseIdentityProvider,
  required: boolean,
): string => {
  const label = enterpriseIdentityProviderLabel(provider);
  return required
    ? `${label} manages sign-in for this email.`
    : `${label} sign-in is available for this email.`;
};

export const enterpriseIdentityConnectionState = (connection: {
  verifiedAt: string | null;
  providerId: string | null;
  requireSso: boolean;
  deletedAt: string | null;
}): EnterpriseIdentityConnectionState => {
  if (connection.deletedAt) return 'revoked';
  if (!connection.verifiedAt) return 'domain_verification_pending';
  if (!connection.providerId) return 'provider_registration_pending';
  return connection.requireSso ? 'enforced' : 'ready';
};
