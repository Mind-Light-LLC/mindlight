import React from 'react';
import { ShieldAlert, FileText, ScrollText } from 'lucide-react';
import { SettingsCtaButton } from '../components/settingsUi';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';

/**
 * These pointed at `/docs/*.pdf`, but `public/docs/` does not exist, so all three 404'd. They
 * now open the live pages that carry the same content. Pages beat checked-in PDFs here: they
 * cannot drift out of sync with the product the way an exported binary does. The first link
 * was also mislabelled, pointing "Privacy policy" at the security policy.
 */
const POLICIES = [
  { label: 'Privacy policy', href: '/privacy-policy' },
  // /trust and /security were parked on 2026-10-04 and redirect home. The
  // privacy standards page carries the retention and erasure terms.
  { label: 'Data retention', href: '/privacy' },
];

export type PrivacySectionProps = {
  onShowAuditLogs: () => void;
  canViewAuditLogs?: boolean;
};

export const PrivacySection: React.FC<PrivacySectionProps> = ({
  onShowAuditLogs,
  canViewAuditLogs = true,
}) => (
  <SettingsSection
    title="Privacy & data"
    description="How your organization's data is isolated and governed."
  >
    <div style={{ padding: '1.1rem 1.25rem' }}>
      <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'flex-start' }}>
        <ShieldAlert size={20} style={{ color: T.gold, flexShrink: 0, marginTop: 2 }} aria-hidden />
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.92rem', color: T.ink }}>
            Sovereign vault active
          </div>
          <p
            style={{ fontSize: '0.82rem', color: T.muted, lineHeight: 1.6, margin: '0.35rem 0 0' }}
          >
            Sensitive data is isolated in a sovereign namespace. Phil reads it at the moment of a
            task, and no model is ever trained on it.
          </p>
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1.1rem' }}>
        {POLICIES.map((p) => (
          <SettingsCtaButton
            key={p.label}
            type="button"
            variant="secondary"
            size="compact"
            onClick={() => window.open(p.href, '_blank', 'noopener,noreferrer')}
            icon={<FileText size={13} aria-hidden />}
          >
            {p.label}
          </SettingsCtaButton>
        ))}
        {canViewAuditLogs ? (
          <SettingsCtaButton
            type="button"
            variant="secondary"
            size="compact"
            onClick={onShowAuditLogs}
            icon={<ScrollText size={13} aria-hidden />}
          >
            Security audit logs
          </SettingsCtaButton>
        ) : null}
      </div>
    </div>
  </SettingsSection>
);
