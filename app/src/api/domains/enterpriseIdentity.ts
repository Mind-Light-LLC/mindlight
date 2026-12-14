import { api } from '../client';

export type EnterpriseProviderKind =
  'microsoft_entra' | 'google_workspace' | 'okta' | 'generic_saml';

export type DomainVerificationStatus =
  'verified' | 'not_found' | 'mismatch' | 'resolver_unavailable';

export interface EnterpriseIdentityDomain {
  id: string;
  domain: string;
  provider_kind: EnterpriseProviderKind;
  verification_token: string;
  verified_at: string | null;
  require_sso: boolean;
  default_role: string;
  updated_at: string;
}

interface DomainResponse {
  domain: EnterpriseIdentityDomain | null;
}

async function invoke<T>(payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await api.invoke('enterprise-identity', payload);
  if (error) throw error;
  return data as T;
}

export const enterpriseIdentityApi = {
  get: (nonprofitId: string) => invoke<DomainResponse>({ action: 'get', nonprofitId }),
  start: (nonprofitId: string, domain: string, providerKind: EnterpriseProviderKind) =>
    invoke<{ domain: EnterpriseIdentityDomain }>({
      action: 'start',
      nonprofitId,
      domain,
      providerKind,
    }),
  verify: (nonprofitId: string, domainId: string) =>
    invoke<{ status: DomainVerificationStatus; checkedAt: string }>({
      action: 'verify',
      nonprofitId,
      domainId,
    }),
};
