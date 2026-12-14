import React, { Suspense, lazy, useState } from 'react';
import api from '@api/client';
import { useToast } from '@components/ui/Toast';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useWorkspace } from '@contexts/WorkspaceContext';
import AuditLogViewer from '../AuditLogViewer';
import { DeleteAccountSection } from '../account';
import { SettingsGroup, SettingsPanelHeader, SettingsRow, SETTINGS_THEME as T } from '../shell';
import { MfaSection } from './MfaSection';
import { ComplianceDocsSection } from './ComplianceDocsSection';
import { ConfidentialModePanel } from './ConfidentialModePanel';
import { PrivacySection } from './PrivacySection';

const EnterpriseIdentitySettings = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- Keep enterprise setup out of the baseline Settings payload.
  import('./EnterpriseIdentitySettings').then((module) => ({
    default: module.EnterpriseIdentitySettings,
  })),
);

export type SecurityComplianceProps = {
  nonprofit?: Record<string, unknown> | null;
  /** Whether the viewer is an organization administrator who may inspect workspace audit logs. */
  canManage?: boolean;
  /** Accepted for shell compatibility; the rail owns navigation. */
  onBack?: () => void;
  /** Control to highlight when opened from a Phil suggestion (e.g. 'mfa-enroll'). */
  prefillControlId?: string;
  /** Open another Settings panel by id. */
  onOpenPanel?: ((panel: string) => void) | null;
};

const pillButtonStyle: React.CSSProperties = {
  padding: '0.42rem 0.9rem',
  borderRadius: T.radiusPill,
  border: `1px solid ${T.borderStrong}`,
  background: T.card,
  color: T.ink,
  fontFamily: T.font,
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
};

void Suspense;
void SurfaceState;
void EnterpriseIdentitySettings;
void ComplianceDocsSection;

/** Security & compliance panel: 2FA, confidential mode, active sessions, audit logs, and account erasure. */
const SecurityCompliance: React.FC<SecurityComplianceProps> = ({
  nonprofit,
  canManage = true,
  prefillControlId,
}) => {
  const [showAuditLogs, setShowAuditLogs] = useState(false);
  const [signingOthersOut, setSigningOthersOut] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const toast = useToast();
  const workspace = useWorkspace() as { isPlatformAdmin?: unknown } | null;
  const isPlatformAdmin = workspace?.isPlatformAdmin === true;
  const np = nonprofit ?? {};
  const npId = typeof np.id === 'string' ? np.id : undefined;

  const handleSignOthersOut = async () => {
    setSigningOthersOut(true);
    setSessionError(null);
    const { error } = await api.supabase.auth.signOut({ scope: 'others' });
    setSigningOthersOut(false);
    if (error) {
      setSessionError('Could not sign out other sessions right now.');
      return;
    }
    toast.success('Other sessions signed out.');
  };

  if (showAuditLogs && canManage) {
    return <AuditLogViewer nonprofitId={npId} onBack={() => setShowAuditLogs(false)} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', fontFamily: T.font }}>
      <SettingsPanelHeader title="Security" />

      <MfaSection highlight={prefillControlId === 'mfa-enroll'} />

      <ConfidentialModePanel
        nonprofitId={npId}
        canManage={canManage}
        isPlatformAdmin={isPlatformAdmin}
      />

      <SettingsGroup title="Active sessions">
        <SettingsRow
          first
          label="Other devices"
          description="Keep this device signed in and sign out any other browser or phone sessions."
          control={
            <button
              type="button"
              style={pillButtonStyle}
              disabled={signingOthersOut}
              onClick={() => void handleSignOthersOut()}
            >
              Sign others out
            </button>
          }
        />
        {sessionError && (
          <p role="alert" style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: T.danger }}>
            {sessionError}
          </p>
        )}
      </SettingsGroup>

      <PrivacySection canViewAuditLogs={canManage} onShowAuditLogs={() => setShowAuditLogs(true)} />

      <DeleteAccountSection />
    </div>
  );
};

export default SecurityCompliance;
