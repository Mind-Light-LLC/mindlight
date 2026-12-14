import React, { useCallback, useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { fetchNonprofitConfidentialMode, setNonprofitConfidentialMode } from '@api';
import { useToast } from '@components/ui/Toast';
import { SettingsCtaButton, SettingsToggle } from '../components/settingsUi';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';

export type ConfidentialModePanelProps = {
  nonprofitId?: string;
  /** Whether the viewer is organization leadership permitted to enable Confidential Mode. */
  canManage?: boolean;
  /** True only for verified Mind Light platform administrators. */
  isPlatformAdmin?: boolean;
};

const S: Record<string, React.CSSProperties> = {
  card: { padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' },
  topRow: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '1.25rem',
    flexWrap: 'wrap',
  },
  lead: { display: 'flex', gap: '0.85rem', alignItems: 'flex-start', minWidth: 0, flex: 1 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    background: T.goldSoft,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleRow: { display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' },
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.2rem 0.6rem',
    borderRadius: T.radiusPill,
    fontSize: '0.72rem',
    fontWeight: 600,
    lineHeight: 1.3,
  },
  bodyCopy: { fontSize: '0.82rem', color: T.muted, lineHeight: 1.6, margin: '0.4rem 0 0' },
  noteCopy: { fontSize: '0.78rem', color: T.muted, lineHeight: 1.55, margin: '0.45rem 0 0' },
  alertRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
    flexWrap: 'wrap',
  },
  confirmBox: {
    padding: '0.9rem 1rem',
    borderRadius: 10,
    background: T.surface,
    border: `1px solid ${T.borderStrong}`,
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
  },
  confirmActions: { display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' },
};

/**
 * Workspace-level Confidential / Survivor and HIPAA Mode control.
 *
 * Reads `public.get_nonprofit_confidential_mode(text)` and writes through
 * `public.set_nonprofit_confidential_mode(text, boolean)`. Organization
 * leadership can enable Confidential Mode; once active, disabling requires
 * Mind Light platform-admin verification so a compromised session cannot
 * silently strip subprocessor or notification protections.
 */
export const ConfidentialModePanel: React.FC<ConfidentialModePanelProps> = ({
  nonprofitId,
  canManage = true,
  isPlatformAdmin = false,
}) => {
  const toast = useToast();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingEnable, setConfirmingEnable] = useState(false);

  const loadState = useCallback(async (orgId: string, isCancelled: () => boolean) => {
    setLoading(true);
    setLoadError(null);
    try {
      const current = await fetchNonprofitConfidentialMode(orgId);
      if (!isCancelled()) setEnabled(current);
    } catch {
      if (!isCancelled()) setLoadError('Could not load Confidential Mode status right now.');
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setConfirmingEnable(false);
    setActionError(null);
    if (!nonprofitId) {
      setEnabled(false);
      setLoadError(null);
      setLoading(false);
    } else {
      void loadState(nonprofitId, () => cancelled);
    }
    return () => {
      cancelled = true;
    };
  }, [loadState, nonprofitId]);

  const applyConfidentialMode = async (next: boolean) => {
    if (!nonprofitId || !canManage || saving || (!next && !isPlatformAdmin)) return;
    setSaving(true);
    setActionError(null);
    try {
      const receipt = await setNonprofitConfidentialMode(nonprofitId, next);
      setEnabled(receipt.enabled);
      if (next) setConfirmingEnable(false);
      toast.success(
        next
          ? 'Confidential Mode is now active and locked on for this workspace.'
          : 'Confidential Mode turned off by platform administrator.',
      );
    } catch {
      setActionError(
        next
          ? 'Could not enable Confidential Mode right now. Please try again.'
          : 'Could not turn off Confidential Mode right now.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRequest = (next: boolean) => {
    setActionError(null);
    if (next) {
      if (!canManage || !nonprofitId || loading || Boolean(loadError) || saving) return;
      setConfirmingEnable(true);
    } else if (enabled && isPlatformAdmin && canManage) {
      void applyConfidentialMode(false);
    }
  };

  const lockedForOrg = enabled && !isPlatformAdmin;
  const toggleDisabled =
    !nonprofitId || loading || Boolean(loadError) || saving || !canManage || lockedForOrg;
  const visibleError = loadError ?? actionError;

  return (
    <SettingsSection
      id="confidential-mode"
      title="Confidential & HIPAA Mode"
      description="Hardened data boundary for survivor services, clinical programs, and confidential client records."
    >
      <div data-testid="confidential-mode-panel" aria-busy={loading || saving} style={S.card}>
        <div style={S.topRow}>
          <div style={S.lead}>
            <div style={S.iconBox}>
              <ShieldCheck size={18} style={{ color: T.gold }} aria-hidden />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={S.titleRow}>
                <span style={{ fontWeight: 600, fontSize: '0.92rem', color: T.ink }}>
                  Survivor &amp; HIPAA boundary
                </span>
                {!loading && !loadError && (
                  <span
                    style={{
                      ...S.badge,
                      background: enabled ? T.goldSoft : T.surface,
                      border: `1px solid ${enabled ? T.borderStrong : T.borderSubtle}`,
                      color: enabled ? T.ink : T.muted,
                    }}
                  >
                    {enabled ? <Lock size={12} aria-hidden /> : null}
                    {enabled ? 'Active (locked)' : 'Standard mode'}
                  </span>
                )}
              </div>
              <p style={S.bodyCopy}>
                Turning this on enforces three workspace-wide protections immediately: AI requests
                route strictly inside Mind Light&apos;s AWS boundary (blocking external non-BAA AI
                and search providers), Phil quality-review sampling is forced off, and outbound SMS,
                iMessage, and email alerts replace message bodies with zero-PHI workspace pointers.
              </p>
              <p style={S.noteCopy}>
                Once enabled, turning Confidential Mode off requires contacting Mind Light support
                (support@mindlight.studio) so a compromised session cannot silently remove
                protections.
                {!canManage && !enabled
                  ? ' Only organization leadership can enable this mode.'
                  : ''}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
            <SettingsToggle
              checked={enabled}
              onChange={handleToggleRequest}
              disabled={toggleDisabled}
              loading={loading || saving}
              label="Confidential and HIPAA Mode"
            />
          </div>
        </div>

        {loading && (
          <p style={{ margin: 0, fontSize: '0.78rem', color: T.muted }}>
            Loading Confidential Mode status...
          </p>
        )}

        {visibleError && (
          <div style={S.alertRow}>
            <p role="alert" style={{ margin: 0, fontSize: '0.78rem', color: T.danger }}>
              {visibleError}
            </p>
            {loadError && nonprofitId ? (
              <SettingsCtaButton
                type="button"
                variant="secondary"
                size="compact"
                disabled={loading}
                onClick={() => void loadState(nonprofitId, () => false)}
              >
                Retry
              </SettingsCtaButton>
            ) : null}
          </div>
        )}

        {confirmingEnable && !enabled && canManage && (
          <div style={S.confirmBox}>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: T.ink }}>
              Confirm enabling Confidential &amp; HIPAA Mode
            </div>
            <p style={{ margin: 0, fontSize: '0.78rem', lineHeight: 1.55, color: T.muted }}>
              This workspace will lock into Mind Light&apos;s AWS-only AI boundary, disable Phil
              quality-review sampling, and send zero-PHI notification links only. Disabling it later
              requires Mind Light support verification.
            </p>
            <div style={S.confirmActions}>
              <SettingsCtaButton
                type="button"
                variant="secondary"
                size="compact"
                disabled={saving}
                onClick={() => setConfirmingEnable(false)}
              >
                Cancel
              </SettingsCtaButton>
              <SettingsCtaButton
                type="button"
                variant="primary"
                size="compact"
                disabled={saving}
                onClick={() => void applyConfidentialMode(true)}
              >
                {saving ? 'Enabling...' : 'Enable Confidential Mode'}
              </SettingsCtaButton>
            </div>
          </div>
        )}
      </div>
    </SettingsSection>
  );
};
