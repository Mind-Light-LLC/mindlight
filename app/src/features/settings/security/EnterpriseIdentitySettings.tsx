import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clipboard, Globe2 } from 'lucide-react';
import { useToast } from '@components/ui/Toast';
import { SurfaceState } from '@components/ui/SurfaceState';
import CustomSelect from '@components/ui/CustomSelect';
import {
  enterpriseIdentityApi,
  type DomainVerificationStatus,
  type EnterpriseIdentityDomain,
  type EnterpriseProviderKind,
} from '@api';
import { SettingsCtaButton } from '../components/settingsUi';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';

const PROVIDERS: Array<{ value: EnterpriseProviderKind; label: string }> = [
  { value: 'microsoft_entra', label: 'Microsoft Entra' },
  { value: 'google_workspace', label: 'Google Workspace' },
  { value: 'okta', label: 'Okta' },
  { value: 'generic_saml', label: 'Another SAML provider' },
];

const STATUS_COPY: Record<DomainVerificationStatus, string> = {
  verified: 'Public DNS returned the exact verification value.',
  not_found: 'The record is not visible yet. DNS changes can take time to propagate.',
  mismatch: 'The DNS host exists, but its TXT value does not match.',
  resolver_unavailable: 'Public DNS resolvers could not be reached. Retry shortly.',
};

export function EnterpriseIdentitySettings({ nonprofitId }: { nonprofitId?: string }) {
  const toast = useToast();
  const [domain, setDomain] = useState<EnterpriseIdentityDomain | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [providerKind, setProviderKind] = useState<EnterpriseProviderKind>('microsoft_entra');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastStatus, setLastStatus] = useState<DomainVerificationStatus | null>(null);

  const load = useCallback(async () => {
    if (!nonprofitId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await enterpriseIdentityApi.get(nonprofitId);
      setDomain(result.domain);
    } catch {
      setError('Enterprise sign-in settings could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!nonprofitId) {
    return <SurfaceState state="not-connected" source="an organization workspace" connect={null} />;
  }
  if (loading)
    return (
      <SurfaceState state="loading" shape="rows" lines={3} label="Loading enterprise sign-in" />
    );
  if (error) return <SurfaceState state="error" message={error} retry={() => void load()} />;

  const create = async () => {
    setSaving(true);
    try {
      const result = await enterpriseIdentityApi.start(nonprofitId, domainInput, providerKind);
      setDomain(result.domain);
      toast.success('DNS verification record created.');
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : 'DNS verification could not be created.',
      );
    } finally {
      setSaving(false);
    }
  };

  const verify = async () => {
    if (!domain) return;
    setSaving(true);
    try {
      const result = await enterpriseIdentityApi.verify(nonprofitId, domain.id);
      setLastStatus(result.status);
      if (result.status === 'verified') {
        setDomain({ ...domain, verified_at: result.checkedAt });
        toast.success('Domain ownership verified.');
      } else toast.warning(STATUS_COPY[result.status]);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'DNS verification failed.');
    } finally {
      setSaving(false);
    }
  };

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch {
      toast.error(`${label} could not be copied.`);
    }
  };

  return (
    <SettingsSection
      title="Enterprise sign-in"
      description="Verify your email domain before connecting Microsoft, Google, Okta, or another SAML provider."
    >
      {!domain ? (
        <div style={{ padding: '1.25rem', display: 'grid', gap: '0.9rem' }}>
          <label style={{ fontSize: 13, fontWeight: 600, color: T.ink }}>
            Email domain
            <input
              value={domainInput}
              onChange={(event) => setDomainInput(event.target.value)}
              placeholder="example.org"
              style={{
                display: 'block',
                width: '100%',
                marginTop: 6,
                padding: '0.7rem',
                border: `1px solid ${T.borderStrong}`,
                borderRadius: 8,
              }}
            />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600, color: T.ink }}>
            Identity provider
            <CustomSelect
              value={providerKind}
              onChange={(event) => setProviderKind(event.target.value as EnterpriseProviderKind)}
              style={{ width: '100%', marginTop: 6 }}
            >
              {PROVIDERS.map((provider) => (
                <option key={provider.value} value={provider.value}>
                  {provider.label}
                </option>
              ))}
            </CustomSelect>
          </label>
          <SettingsCtaButton
            type="button"
            onClick={() => void create()}
            disabled={saving || !domainInput.trim()}
          >
            {saving ? 'Creating…' : 'Create verification record'}
          </SettingsCtaButton>
        </div>
      ) : (
        <div style={{ padding: '1.25rem', display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {domain.verified_at ? (
              <Check size={18} color={T.success} aria-hidden />
            ) : (
              <Globe2 size={18} color={T.gold} aria-hidden />
            )}
            <div>
              <strong style={{ color: T.ink }}>{domain.domain}</strong>
              <div style={{ color: T.muted, fontSize: 12 }}>
                {domain.verified_at ? 'Verified' : 'Waiting for DNS'}
              </div>
            </div>
          </div>
          {[
            ['Host', `_mindlight-verification.${domain.domain}`],
            ['TXT value', `mindlight-verification=${domain.verification_token}`],
          ].map(([label, value]) => (
            <div
              key={label}
              style={{
                padding: '0.85rem',
                border: `1px solid ${T.borderSubtle}`,
                borderRadius: 10,
              }}
            >
              <div style={{ color: T.muted, fontSize: 11, marginBottom: 5 }}>{label}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <code style={{ flex: 1, overflowWrap: 'anywhere', color: T.ink }}>{value}</code>
                <button
                  type="button"
                  aria-label={`Copy ${label}`}
                  onClick={() => void copy(value, label)}
                  style={{
                    border: 0,
                    background: 'transparent',
                    color: T.muted,
                    cursor: 'pointer',
                  }}
                >
                  <Clipboard size={16} />
                </button>
              </div>
            </div>
          ))}
          {lastStatus && (
            <div
              role="status"
              style={{ fontSize: 13, color: lastStatus === 'verified' ? T.success : T.muted }}
            >
              {STATUS_COPY[lastStatus]}
            </div>
          )}
          {!domain.verified_at && (
            <SettingsCtaButton type="button" onClick={() => void verify()} disabled={saving}>
              {saving ? 'Checking public DNS…' : 'Verify domain'}
            </SettingsCtaButton>
          )}
        </div>
      )}
    </SettingsSection>
  );
}
