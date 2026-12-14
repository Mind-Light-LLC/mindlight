import React, { useState, useEffect } from 'react';
import { Shield, Clock, User, Activity } from 'lucide-react';
import { api } from '@api/client';
import { SettingsBackButton } from './components/settingsUi';
import { SettingsSection, SETTINGS_THEME as T } from './shell';

type AuditLogRow = {
  id?: string;
  action?: string;
  event_type?: string;
  details?: string;
  created_at?: string;
};

export type AuditLogViewerProps = {
  nonprofitId?: string;
  onBack: () => void;
  /** Back-control copy for the surface that opened the viewer. */
  backLabel?: string;
};

/**
 * AuditLogViewer — displays audit logs for a nonprofit.
 * Shows a timeline of security-relevant events (logins, permission changes, etc.).
 *
 * Repainted from the settings tokens. This was `#fff` card / `#000` title /
 * `#1a1a1a` rows / `#888` / `#aaa` metadata, all literals, so on the evening
 * canvas it was the same white slab under a near-invisible black heading that
 * the Phil AI panel was. It keeps its back control, unlike the panels the rail
 * reaches directly: this is a drill-in from Phil AI and from Security, and back
 * is the only way out.
 */
const AuditLogViewer = ({
  nonprofitId,
  onBack,
  backLabel = 'Back to security',
}: AuditLogViewerProps) => {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLogs = async () => {
      if (!nonprofitId) {
        setLoading(false);
        return;
      }
      try {
        const { data, error } = await api.query('audit_logs', (q) =>
          q.eq('nonprofit_id', nonprofitId).order('created_at', { ascending: false }).limit(50),
        );
        if (!error && data) setLogs(data as AuditLogRow[]);
      } catch (err) {
        console.warn(
          '[AuditLogViewer] Could not fetch logs:',
          err instanceof Error ? err.message : err,
        );
      } finally {
        setLoading(false);
      }
    };
    void fetchLogs();
  }, [nonprofitId]);

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div style={{ width: '100%', paddingBottom: '3rem', fontFamily: T.font }}>
      <SettingsBackButton onClick={onBack} label={backLabel} />

      <SettingsSection
        title="Audit logs"
        description={`Security-relevant events for this workspace. ${logs.length} event${
          logs.length === 1 ? '' : 's'
        } recorded.`}
      >
        <div style={{ padding: '1.35rem 1.5rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              marginBottom: '1.25rem',
            }}
          >
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: T.goldSoft,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Shield size={17} style={{ color: T.gold }} aria-hidden />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: T.ink }}>
                Event timeline
              </div>
              <div style={{ fontSize: '0.75rem', color: T.muted }}>
                {logs.length} event{logs.length === 1 ? '' : 's'} recorded
              </div>
            </div>
          </div>

          {loading ? (
            <div
              style={{ textAlign: 'center', padding: '3rem', color: T.muted, fontSize: '0.88rem' }}
            >
              Loading audit logs...
            </div>
          ) : logs.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '3.5rem 2rem',
                background: T.surface,
                borderRadius: 14,
                border: `1px dashed ${T.borderStrong}`,
              }}
            >
              <Activity size={36} style={{ color: T.muted, marginBottom: '1rem' }} aria-hidden />
              <h4 style={{ fontSize: '0.95rem', color: T.ink, margin: '0 0 0.5rem' }}>
                No audit logs yet
              </h4>
              <p
                style={{
                  fontSize: '0.83rem',
                  color: T.muted,
                  maxWidth: 400,
                  margin: '0 auto',
                  lineHeight: 1.6,
                }}
              >
                Security events such as logins, permission changes, and data exports will appear
                here.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {logs.map((log, idx) => (
                <div
                  key={log.id || idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1rem',
                    padding: '0.7rem 0.95rem',
                    background: T.surface,
                    borderRadius: 12,
                    border: `1px solid ${T.borderSubtle}`,
                  }}
                >
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: T.goldSoft,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <User size={14} style={{ color: T.gold }} aria-hidden />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: T.ink }}>
                      {log.action || log.event_type || 'Event'}
                    </div>
                    {log.details && (
                      <div style={{ fontSize: '0.72rem', color: T.muted }}>{log.details}</div>
                    )}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      fontSize: '0.7rem',
                      color: T.muted,
                      flexShrink: 0,
                    }}
                  >
                    <Clock size={11} aria-hidden />
                    {formatDate(log.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </SettingsSection>
    </div>
  );
};

export default AuditLogViewer;
